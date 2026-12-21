// VANTA's native side. The interface is a React page; websites run in child
// webviews that this file creates, moves, and reports on. Websites never get IPC.
use serde::Serialize;
use tauri::menu::{
    AboutMetadata, CheckMenuItemBuilder, MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder,
};
use tauri::webview::{DownloadEvent, NewWindowResponse, PageLoadEvent};
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Rect, Runtime, Url, Webview, WebviewBuilder,
    WebviewUrl, WebviewWindowBuilder, Window,
};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Mutex, OnceLock};

#[derive(Clone, Serialize)]
struct WebEvent {
    label: String,
    kind: &'static str,
    url: Option<String>,
    title: Option<String>,
    ok: Option<bool>,
    size: Option<u64>,
}

fn send<R: Runtime>(app: &AppHandle<R>, label: &str, kind: &'static str, url: Option<String>, title: Option<String>, ok: Option<bool>) {
    let _ = app.emit("web", WebEvent { label: label.into(), kind, url, title, ok, size: None });
}

// Google and many other sites serve their old, basic pages to a browser they
// don't recognise. On macOS the website view leaves out the "Version/… Safari/…"
// part every Safari sends, so VANTA adds it back with the installed Safari's
// version. Linux (WebKitGTK) and Windows (WebView2) already identify properly,
// and WebKitGTK's per-site fixes only apply to its own identity, so those keep it.
fn user_agent() -> Option<String> {
    #[cfg(target_os = "macos")]
    {
        static UA: OnceLock<String> = OnceLock::new();
        let ua = UA.get_or_init(|| {
            let v = std::fs::read_to_string("/Applications/Safari.app/Contents/Info.plist")
                .ok()
                .and_then(|s| {
                    let at = s.find("<key>CFBundleShortVersionString</key>")?;
                    let rest = &s[at..];
                    let a = rest.find("<string>")? + 8;
                    let b = rest[a..].find("</string>")? + a;
                    Some(rest[a..b].trim().to_string())
                })
                .filter(|v| !v.is_empty() && v.chars().all(|c| c.is_ascii_digit() || c == '.'))
                .unwrap_or_else(|| "18.0".into());
            format!("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/{v} Safari/605.1.15")
        });
        Some(ua.clone())
    }
    #[cfg(not(target_os = "macos"))]
    {
        None
    }
}

// Website downloads go to the real Downloads folder, under a name that doesn't
// overwrite anything there. VANTA's Files then shows them in ~/Downloads and
// opens them in its own viewers (read through the asset protocol).
fn downloads() -> &'static Mutex<HashMap<String, PathBuf>> {
    static D: OnceLock<Mutex<HashMap<String, PathBuf>>> = OnceLock::new();
    D.get_or_init(|| Mutex::new(HashMap::new()))
}

fn free_path(dir: &std::path::Path, name: &str) -> PathBuf {
    let first = dir.join(name);
    if !first.exists() {
        return first;
    }
    let (stem, ext) = match name.rfind('.') {
        Some(i) if i > 0 => (&name[..i], &name[i..]),
        _ => (name, ""),
    };
    (1..1000)
        .map(|n| dir.join(format!("{stem} ({n}){ext}")))
        .find(|p| !p.exists())
        .unwrap_or(first)
}

fn view<R: Runtime>(app: &AppHandle<R>, label: &str) -> Result<Webview<R>, String> {
    app.get_webview(label).ok_or_else(|| format!("no webview {label}"))
}

fn rect(x: f64, y: f64, w: f64, h: f64) -> Rect {
    Rect {
        position: LogicalPosition::new(x, y).into(),
        size: LogicalSize::new(w.max(1.0), h.max(1.0)).into(),
    }
}

// Pages report their favicon and nothing else. They cannot call VANTA: the
// script only sets document.title-style data VANTA reads through title events.
//
// A right-click is the one exception: the page has no way to call VANTA, so the
// script briefly writes the click into document.title behind a marker, and the
// title handler below turns it into a "ctx" event instead of a title.
const PAGE_SCRIPT: &str = r#"
(() => {
  const icon = () => {
    const l = document.querySelector('link[rel~="icon"]');
    return l ? l.href : location.origin + '/favicon.ico';
  };
  window.__vantaIcon = icon;
  if (window !== window.top) return;
  document.addEventListener('contextmenu', e => {
    if (e.defaultPrevented) return; // the site draws its own menu
    e.preventDefault();
    const t = e.target instanceof Element ? e.target : e.target.parentElement;
    const a = t && t.closest('a[href]');
    const img = t && t.closest('img');
    const ed = t && t.closest('input, textarea, [contenteditable=""], [contenteditable="true"]');
    const msg = {
      x: e.clientX, y: e.clientY,
      link: a ? a.href : null,
      image: img ? (img.currentSrc || img.src) : null,
      editable: !!ed,
      text: (() => {
        const f = document.activeElement;
        if (f && /^(INPUT|TEXTAREA)$/.test(f.tagName) && typeof f.selectionStart === 'number' && f.selectionEnd > f.selectionStart) {
          return f.value.slice(f.selectionStart, f.selectionEnd);
        }
        return String(getSelection() || '');
      })().trim().slice(0, 5000),
    };
    const was = document.title;
    document.title = '\u2063vanta:ctx:' + JSON.stringify(msg);
    setTimeout(() => { document.title = was; }, 80);
  });
})();
"#;
const CTX_MARK: &str = "\u{2063}vanta:ctx:";

#[tauri::command]
async fn web_open(app: AppHandle, window: Window, label: String, url: String, x: f64, y: f64, w: f64, h: f64, incognito: bool) -> Result<(), String> {
    if app.get_webview(&label).is_some() {
        return Ok(());
    }
    let target = Url::parse(&url).map_err(|e| e.to_string())?;
    let (a, b, c, d, e) = (app.clone(), app.clone(), app.clone(), app.clone(), app.clone());
    let (l1, l2, l3) = (label.clone(), label.clone(), label.clone());
    let builder = WebviewBuilder::new(&label, WebviewUrl::External(target));
    let builder = match user_agent() {
        Some(ua) => builder.user_agent(&ua),
        None => builder,
    };
    let dl_dir = app.path().download_dir().ok();
    let builder = builder
        .incognito(incognito)
        .initialization_script(PAGE_SCRIPT)
        .on_page_load(move |wv, p| {
            let kind = match p.event() {
                PageLoadEvent::Started => "start",
                PageLoadEvent::Finished => "finish",
            };
            send(&a, wv.label(), kind, Some(p.url().to_string()), None, None);
        })
        .on_document_title_changed(move |wv, title| match title.strip_prefix(CTX_MARK) {
            Some(json) => send(&b, wv.label(), "ctx", None, Some(json.to_string()), None),
            None => send(&b, wv.label(), "title", None, Some(title), None),
        })
        .on_navigation(move |u| {
            send(&c, &l1, "nav", Some(u.to_string()), None, None);
            true
        })
        .on_new_window(move |u, _| {
            send(&d, &l2, "newwin", Some(u.to_string()), None, None);
            NewWindowResponse::Deny
        })
        .on_download(move |_, ev| {
            match ev {
                DownloadEvent::Requested { url, destination } => {
                    let name = destination
                        .file_name()
                        .map(|n| n.to_string_lossy().to_string())
                        .filter(|n| !n.is_empty())
                        .unwrap_or_else(|| "download".into());
                    if let Some(dir) = &dl_dir {
                        *destination = free_path(dir, &name);
                    }
                    let at = destination.to_string_lossy().to_string();
                    if let Ok(mut m) = downloads().lock() {
                        m.insert(url.to_string(), destination.clone());
                    }
                    send(&e, &l3, "download", Some(url.to_string()), Some(at), None);
                }
                DownloadEvent::Finished { url, path, success } => {
                    let key = url.to_string();
                    let at = path.or_else(|| downloads().lock().ok().and_then(|mut m| m.remove(&key)));
                    let size = at.as_ref().and_then(|p| std::fs::metadata(p).ok()).map(|m| m.len());
                    let _ = e.emit("web", WebEvent {
                        label: l3.clone(),
                        kind: "downloaded",
                        url: Some(key),
                        title: at.map(|p| p.to_string_lossy().to_string()),
                        ok: Some(success),
                        size,
                    });
                }
                _ => {}
            }
            true
        });
    window
        .add_child(builder, LogicalPosition::new(x, y), LogicalSize::new(w.max(1.0), h.max(1.0)))
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn web_navigate(app: AppHandle, label: String, url: String) -> Result<(), String> {
    view(&app, &label)?.navigate(Url::parse(&url).map_err(|e| e.to_string())?).map_err(|e| e.to_string())
}

#[tauri::command]
fn web_bounds(app: AppHandle, label: String, x: f64, y: f64, w: f64, h: f64) -> Result<(), String> {
    view(&app, &label)?.set_bounds(rect(x, y, w, h)).map_err(|e| e.to_string())
}

#[tauri::command]
fn web_visible(app: AppHandle, label: String, show: bool) -> Result<(), String> {
    let v = view(&app, &label)?;
    if show { v.show() } else { v.hide() }.map_err(|e| e.to_string())
}

#[tauri::command]
fn web_focus(app: AppHandle, label: String) -> Result<(), String> {
    view(&app, &label)?.set_focus().map_err(|e| e.to_string())
}

#[tauri::command]
fn web_close(app: AppHandle, label: String) -> Result<(), String> {
    match app.get_webview(&label) {
        Some(v) => v.close().map_err(|e| e.to_string()),
        None => Ok(()),
    }
}

#[tauri::command]
fn web_eval(app: AppHandle, label: String, js: String) -> Result<(), String> {
    view(&app, &label)?.eval(js).map_err(|e| e.to_string())
}

#[tauri::command]
fn web_reload(app: AppHandle, label: String) -> Result<(), String> {
    view(&app, &label)?.reload().map_err(|e| e.to_string())
}

#[tauri::command]
fn web_zoom(app: AppHandle, label: String, factor: f64) -> Result<(), String> {
    view(&app, &label)?.set_zoom(factor).map_err(|e| e.to_string())
}

#[tauri::command]
fn web_print(app: AppHandle, label: String) -> Result<(), String> {
    view(&app, &label)?.print().map_err(|e| e.to_string())
}

#[tauri::command]
fn web_inspect(app: AppHandle, label: String) -> Result<(), String> {
    view(&app, &label)?.open_devtools();
    Ok(())
}

// The system clipboard, for the page menu over websites: the click lands in
// the overlay, not the page, so the page cannot copy or paste for itself.
#[tauri::command]
fn clip_write(text: String) -> Result<(), String> {
    arboard::Clipboard::new().and_then(|mut c| c.set_text(text)).map_err(|e| e.to_string())
}

#[tauri::command]
fn clip_read() -> Result<String, String> {
    arboard::Clipboard::new().and_then(|mut c| c.get_text()).map_err(|e| e.to_string())
}

// The overlay: one transparent VANTA page per window, kept hidden above the
// websites. Menus that open while a website is showing draw here, so they look
// like VANTA's and not like the system's. Its page is the app itself (#overlay).
fn overlay_of<R: Runtime>(window: &Window<R>) -> String {
    format!("{}--overlay", window.label())
}

#[tauri::command]
async fn overlay_prepare(app: AppHandle, window: Window) -> Result<(), String> {
    let label = overlay_of(&window);
    if app.get_webview(&label).is_some() {
        return Ok(());
    }
    let b = WebviewBuilder::new(&label, WebviewUrl::App("index.html#overlay".into()))
        .transparent(true)
        .focused(false);
    let v = window
        .add_child(b, LogicalPosition::new(0.0, 0.0), LogicalSize::new(1.0, 1.0))
        .map_err(|e| e.to_string())?;
    v.hide().map_err(|e| e.to_string())
}

#[tauri::command]
fn overlay_show(app: AppHandle, window: Window) -> Result<(), String> {
    let v = view(&app, &overlay_of(&window))?;
    let scale = window.scale_factor().map_err(|e| e.to_string())?;
    let size = window.inner_size().map_err(|e| e.to_string())?.to_logical::<f64>(scale);
    // Re-adding the view puts it above every website opened since.
    v.reparent(&window).map_err(|e| e.to_string())?;
    v.set_bounds(rect(0.0, 0.0, size.width, size.height)).map_err(|e| e.to_string())?;
    v.show().map_err(|e| e.to_string())?;
    v.set_focus().map_err(|e| e.to_string())
}

#[tauri::command]
fn overlay_hide(app: AppHandle, window: Window) -> Result<(), String> {
    if let Some(v) = app.get_webview(&overlay_of(&window)) {
        v.hide().map_err(|e| e.to_string())?;
        v.set_bounds(rect(0.0, 0.0, 1.0, 1.0)).map_err(|e| e.to_string())?;
    }
    Ok(())
}

static WIN_N: AtomicUsize = AtomicUsize::new(0);

// A browser window. `query` (already encoded) can carry url=… for its first tab.
#[tauri::command]
async fn new_window(app: AppHandle, incognito: bool, query: Option<String>) -> Result<(), String> {
    let n = WIN_N.fetch_add(1, Ordering::Relaxed);
    let label = format!("w-{n}-{}", if incognito { "i" } else { "n" });
    let mut page = String::from(if incognito { "index.html?stage=browser&incognito" } else { "index.html?stage=browser" });
    if let Some(q) = query.filter(|q| !q.is_empty() && !q.contains('#')) {
        page.push('&');
        page.push_str(&q);
    }
    let b = WebviewWindowBuilder::new(&app, &label, WebviewUrl::App(page.into()))
        .title(if incognito { "VANTA (Incognito)" } else { "VANTA" })
        .inner_size(1360.0, 860.0)
        .min_inner_size(1100.0, 700.0)
        .background_color(tauri::window::Color(11, 11, 13, 255))
        .disable_drag_drop_handler();
    #[cfg(target_os = "macos")]
    let b = b
        .title_bar_style(tauri::TitleBarStyle::Overlay)
        .hidden_title(true)
        .traffic_light_position(LogicalPosition::new(18.0, 24.0));
    #[cfg(not(target_os = "macos"))]
    let b = b.decorations(false);
    b.build().map_err(|e| e.to_string())?;
    Ok(())
}

// Files, Terminal, Text Editor and the viewers each open in a window of their
// own, as apps do on a desktop. `query` is already encoded: app=…&url=vanta://…
#[tauri::command]
async fn open_app(app: AppHandle, window: Window, kind: String, query: String, title: String) -> Result<(), String> {
    if query.contains('#') {
        return Err("bad query".into());
    }
    let n = WIN_N.fetch_add(1, Ordering::Relaxed);
    let label = format!("app-{n}");
    let (w, h, mw, mh) = match kind.as_str() {
        "terminal" => (820.0, 520.0, 420.0, 260.0),
        "files" => (1040.0, 660.0, 560.0, 380.0),
        "editor" => (920.0, 680.0, 420.0, 300.0),
        "player" => (960.0, 600.0, 400.0, 260.0),
        "papers" => (880.0, 860.0, 420.0, 320.0),
        _ => (960.0, 680.0, 400.0, 300.0),
    };
    let page = format!("index.html?stage=app&{query}");
    let mut b = WebviewWindowBuilder::new(&app, &label, WebviewUrl::App(page.into()))
        .title(&title)
        .inner_size(w, h)
        .min_inner_size(mw, mh)
        .background_color(tauri::window::Color(30, 30, 33, 255))
        .disable_drag_drop_handler();
    // Cascade from the window it was opened from, the way desktops do.
    if let (Ok(pos), Ok(scale)) = (window.outer_position(), window.scale_factor()) {
        let step = 32.0 * ((n % 6) as f64 + 1.0);
        let p = pos.to_logical::<f64>(scale);
        b = b.position(p.x + step, p.y + step);
    } else {
        b = b.center();
    }
    #[cfg(target_os = "macos")]
    let b = b
        .title_bar_style(tauri::TitleBarStyle::Overlay)
        .hidden_title(true)
        .traffic_light_position(LogicalPosition::new(17.0, 28.0));
    #[cfg(not(target_os = "macos"))]
    let b = b.decorations(false);
    let win = b.build().map_err(|e| e.to_string())?;
    let _ = win.set_focus();
    Ok(())
}

// Links opened from an app window go to a browser window: the main one if it's
// open, otherwise a new one.
#[tauri::command]
async fn open_in_browser(app: AppHandle, url: String) -> Result<(), String> {
    // windows(), not webview_windows(): a browser window showing a website holds
    // several webviews and no longer counts as a single-webview window.
    let target = app
        .windows()
        .into_iter()
        .filter(|(l, _)| l == "main" || (l.starts_with("w-") && l.ends_with("-n")))
        .min_by_key(|(l, _)| if l == "main" { 0 } else { 1 });
    if let Some((label, w)) = target {
        let _ = w.unminimize();
        let _ = w.set_focus();
        app.emit_to(label.as_str(), "open-url", url).map_err(|e| e.to_string())?;
        return Ok(());
    }
    let q: String = url
        .bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => (b as char).to_string(),
            _ => format!("%{b:02X}"),
        })
        .collect();
    new_window(app, false, Some(format!("url={q}"))).await
}

// The macOS menu bar, laid out the way browsers lay theirs out. Every item
// sends its id to the focused window, which runs the same command its keyboard
// shortcut would.
fn menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<tauri::menu::Menu<R>> {
    let item = |id: &str, text: &str, acc: Option<&str>| {
        let b = MenuItemBuilder::with_id(id, text);
        match acc { Some(a) => b.accelerator(a), None => b }.build(app)
    };
    let app_menu = SubmenuBuilder::new(app, "VANTA")
        .item(&PredefinedMenuItem::about(app, Some("About VANTA"), Some(AboutMetadata { name: Some("VANTA".into()), version: Some("1.0".into()), credits: Some("Provided by μLearn".into()), ..Default::default() }))?)
        .separator()
        .item(&item("settings", "Settings…", Some("CmdOrCtrl+,"))?)
        .item(&item("extensions", "Extensions", None)?)
        .separator()
        .item(&item("clear-data", "Delete Browsing Data…", Some("CmdOrCtrl+Shift+Backspace"))?)
        .separator()
        .services()
        .separator()
        .hide()
        .hide_others()
        .show_all()
        .separator()
        .quit()
        .build()?;
    let file = SubmenuBuilder::new(app, "File")
        .item(&item("new-tab", "New Tab", Some("CmdOrCtrl+T"))?)
        .item(&item("new-window", "New Window", Some("CmdOrCtrl+N"))?)
        .item(&item("new-incognito", "New Incognito Window", Some("CmdOrCtrl+Shift+N"))?)
        .item(&item("reopen-tab", "Reopen Closed Tab", Some("CmdOrCtrl+Shift+T"))?)
        .item(&item("open-location", "Open Location…", Some("CmdOrCtrl+L"))?)
        .separator()
        .item(&item("close-window", "Close Window", Some("CmdOrCtrl+Shift+W"))?)
        .item(&item("close-tab", "Close Tab", Some("CmdOrCtrl+W"))?)
        .item(&item("save-page", "Save Page As…", Some("CmdOrCtrl+S"))?)
        .separator()
        .item(&item("files", "Files", Some("CmdOrCtrl+Alt+E"))?)
        .item(&item("terminal", "Terminal", Some("Ctrl+Alt+T"))?)
        .separator()
        .item(&item("print", "Print…", Some("CmdOrCtrl+P"))?)
        .build()?;
    let find = SubmenuBuilder::new(app, "Find")
        .item(&item("find", "Find…", Some("CmdOrCtrl+F"))?)
        .item(&item("find-next", "Find Next", Some("CmdOrCtrl+G"))?)
        .item(&item("find-prev", "Find Previous", Some("CmdOrCtrl+Shift+G"))?)
        .build()?;
    let edit = SubmenuBuilder::new(app, "Edit")
        .undo()
        .redo()
        .separator()
        .cut()
        .copy()
        .paste()
        .select_all()
        .separator()
        .item(&find)
        .build()?;
    let dev = SubmenuBuilder::new(app, "Developer")
        .item(&item("view-source", "View Source", Some("CmdOrCtrl+Alt+U"))?)
        .item(&item("devtools", "Developer Tools", Some("CmdOrCtrl+Alt+I"))?)
        .item(&item("inspect", "Inspect Elements", Some("CmdOrCtrl+Alt+C"))?)
        .item(&item("console", "JavaScript Console", Some("CmdOrCtrl+Alt+J"))?)
        .build()?;
    let bar = CheckMenuItemBuilder::with_id("bookmarks-bar", "Always Show Bookmarks Bar").accelerator("CmdOrCtrl+Shift+B").build(app)?;
    let view_menu = SubmenuBuilder::new(app, "View")
        .item(&bar)
        .separator()
        .item(&item("stop", "Stop", Some("CmdOrCtrl+."))?)
        .item(&item("reload", "Reload This Page", Some("CmdOrCtrl+R"))?)
        .item(&item("hard-reload", "Force Reload This Page", Some("CmdOrCtrl+Shift+R"))?)
        .separator()
        .item(&item("fullscreen", "Enter Full Screen", Some("Ctrl+CmdOrCtrl+F"))?)
        .item(&item("zoom-reset", "Actual Size", Some("CmdOrCtrl+0"))?)
        .item(&item("zoom-in", "Zoom In", Some("CmdOrCtrl+="))?)
        .item(&item("zoom-out", "Zoom Out", Some("CmdOrCtrl+-"))?)
        .separator()
        .item(&dev)
        .build()?;
    let history = SubmenuBuilder::new(app, "History")
        .item(&item("home", "Home", Some("CmdOrCtrl+Shift+H"))?)
        .item(&item("back", "Back", Some("CmdOrCtrl+["))?)
        .item(&item("forward", "Forward", Some("CmdOrCtrl+]"))?)
        .separator()
        .item(&item("history", "Show Full History", Some("CmdOrCtrl+Y"))?)
        .build()?;
    let bookmarks = SubmenuBuilder::new(app, "Bookmarks")
        .item(&item("bookmark-manager", "Bookmark Manager", Some("CmdOrCtrl+Alt+B"))?)
        .item(&item("bookmark", "Bookmark This Tab…", Some("CmdOrCtrl+D"))?)
        .item(&item("bookmark-all", "Bookmark All Tabs…", Some("CmdOrCtrl+Shift+D"))?)
        .build()?;
    let tab = SubmenuBuilder::new(app, "Tab")
        .item(&item("next-tab", "Select Next Tab", Some("CmdOrCtrl+Alt+Right"))?)
        .item(&item("prev-tab", "Select Previous Tab", Some("CmdOrCtrl+Alt+Left"))?)
        .separator()
        .item(&item("duplicate-tab", "Duplicate Tab", None)?)
        .item(&item("pin-tab", "Pin Tab", None)?)
        .item(&item("mute-tab", "Mute Site", None)?)
        .build()?;
    // This id makes macOS treat it as the app's Window menu, which lists every
    // open window (browser windows and app windows) like any Mac app does.
    let window = SubmenuBuilder::with_id(app, tauri::menu::WINDOW_SUBMENU_ID, "Window")
        .minimize()
        .maximize()
        .separator()
        .item(&item("downloads", "Downloads", Some("CmdOrCtrl+Alt+L"))?)
        .item(&item("task-manager", "Task Manager", None)?)
        .build()?;
    let help = SubmenuBuilder::with_id(app, tauri::menu::HELP_SUBMENU_ID, "Help")
        .item(&item("help", "VANTA Help", None)?)
        .item(&item("about", "About VANTA", None)?)
        .build()?;
    MenuBuilder::new(app)
        .items(&[&app_menu, &file, &edit, &view_menu, &history, &bookmarks, &tab, &window, &help])
        .build()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Linux: WebKitGTK's DMA-BUF renderer draws a blank window on NVIDIA's own
    // driver. Turn it off there, unless the user has already chosen.
    #[cfg(target_os = "linux")]
    if std::path::Path::new("/proc/driver/nvidia").exists() && std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            // Updates: checked from the page (src/browser/Updater.jsx) against the
            // latest GitHub release, verified with the public key in tauri.conf.json.
            #[cfg(desktop)]
            app.handle().plugin(tauri_plugin_updater::Builder::new().build())?;
            #[cfg(target_os = "macos")]
            {
                let m = menu(app.handle())?;
                app.set_menu(m)?;
                app.on_menu_event(|app, ev| {
                    let id = ev.id().0.clone();
                    let target = app
                        .windows()
                        .into_iter()
                        .find(|(_, w)| w.is_focused().unwrap_or(false))
                        .map(|(l, _)| l)
                        .unwrap_or_else(|| "main".into());
                    let _ = app.emit_to(target.as_str(), "menu", id);
                });
            }
            // Debug builds only: VANTA_DEV_QUERY="stage=browser&noboot" opens the
            // window with those review switches (see src/lib/dev.js).
            #[cfg(debug_assertions)]
            if let (Ok(q), Some(w)) = (std::env::var("VANTA_DEV_QUERY"), app.get_webview_window("main")) {
                if let Ok(mut u) = w.url() {
                    u.set_query(Some(&q));
                    let _ = w.navigate(u);
                }
            }
            let _ = app;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            web_open, web_navigate, web_bounds, web_visible, web_focus, web_close, web_eval, web_reload, web_zoom,
            web_print, web_inspect, new_window, open_app, open_in_browser, overlay_prepare, overlay_show, overlay_hide,
            clip_write, clip_read
        ])
        .run(tauri::generate_context!())
        .expect("error while running VANTA");
}
