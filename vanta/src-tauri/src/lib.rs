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

#[derive(Clone, Serialize)]
struct WebEvent {
    label: String,
    kind: &'static str,
    url: Option<String>,
    title: Option<String>,
    ok: Option<bool>,
}

fn send<R: Runtime>(app: &AppHandle<R>, label: &str, kind: &'static str, url: Option<String>, title: Option<String>, ok: Option<bool>) {
    let _ = app.emit("web", WebEvent { label: label.into(), kind, url, title, ok });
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
    let builder = WebviewBuilder::new(&label, WebviewUrl::External(target))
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
                DownloadEvent::Requested { url, .. } => send(&e, &l3, "download", Some(url.to_string()), None, None),
                DownloadEvent::Finished { url, success, .. } => send(&e, &l3, "downloaded", Some(url.to_string()), None, Some(success)),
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

#[tauri::command]
async fn new_window(app: AppHandle, incognito: bool) -> Result<(), String> {
    let n = app.webview_windows().len();
    let label = format!("w-{n}-{}", if incognito { "i" } else { "n" });
    let page = if incognito { "index.html?stage=browser&incognito" } else { "index.html?stage=browser" };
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
    let window = SubmenuBuilder::new(app, "Window")
        .minimize()
        .maximize()
        .separator()
        .item(&item("downloads", "Downloads", Some("CmdOrCtrl+Alt+L"))?)
        .item(&item("task-manager", "Task Manager", None)?)
        .build()?;
    let help = SubmenuBuilder::new(app, "Help")
        .item(&item("help", "VANTA Help", None)?)
        .item(&item("about", "About VANTA", None)?)
        .build()?;
    MenuBuilder::new(app)
        .items(&[&app_menu, &file, &edit, &view_menu, &history, &bookmarks, &tab, &window, &help])
        .build()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            #[cfg(target_os = "macos")]
            {
                let m = menu(app.handle())?;
                app.set_menu(m)?;
                app.on_menu_event(|app, ev| {
                    let id = ev.id().0.clone();
                    let target = app
                        .webview_windows()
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
            web_print, web_inspect, new_window, overlay_prepare, overlay_show, overlay_hide, clip_write, clip_read
        ])
        .run(tauri::generate_context!())
        .expect("error while running VANTA");
}
