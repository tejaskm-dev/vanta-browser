// The browser after the intro. A quiet new tab until the game gives it work.
import { greeting } from '@intro/script.js';
import { VMark } from '../components/VMark.jsx';
import { Icon } from '../components/Icon.jsx';

export function NewTab({ name }) {
  return (
    <main className="newtab-page">
      <div className="nt-lines" />
      <VMark size={120} paper shadow />
      <h1 className="display nt-h">{greeting().replace('.', '')}{name ? `, ${name}` : ''}.</h1>
      <label className="nt-search">
        <Icon name="search" size={18} />
        <span className="sr-only">Search or enter a vanta:// address</span>
        <input placeholder="Search or enter a vanta:// address" disabled />
      </label>
    </main>
  );
}
