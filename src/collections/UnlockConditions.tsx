import { collectSections, type CollectionEntry } from './model';

const conversionNotes = 'https://eu.finalfantasyxiv.com/lodestone/topics/detail/d7db61f938f9cea65e4c5cd261918edb036b3004/';

export function UnlockConditions({ entry }: { entry: CollectionEntry }) {
  const { acquisition } = entry;
  const routes = acquisition?.routes ?? [];
  const item = acquisition?.item;
  const guide = entry.category === 'music' && entry.detail;
  const collectLink = acquisition?.collectId !== undefined
    ? `https://ffxivcollect.com/${collectSections[entry.category]}/${acquisition.collectId}` : undefined;
  return <section className="collection-unlocks" aria-label="How to unlock">
    <h3>How to unlock</h3>
    {item && <div className="collection-item">
      <span>Use <strong>{item.name}</strong></span>
      {item.marketable && <small>Can be listed on the Market Board</small>}
    </div>}
    {routes.length > 0 ? <ul>
      {routes.map((route, index) => <li key={index}>
        <span className="collection-route-type">{route.type}{route.limited && ' · Limited time'}</span>
        <span>{route.text}</span>
        {route.requirement && <small>{route.requirement}</small>}
      </li>)}
    </ul> : <p>{guide || 'Acquisition source unconfirmed.'}</p>}
    <footer>
      {collectLink && <a href={collectLink} target="_blank" rel="noreferrer">FFXIV Collect</a>}
      {acquisition?.legacyEyewear && <a href={conversionNotes} target="_blank" rel="noreferrer">Patch 7.0 notes</a>}
      {(item || guide || routes.some(r => r.requirement)) && <a href="https://v2.xivapi.com/" target="_blank" rel="noreferrer">XIVAPI</a>}
    </footer>
  </section>;
}
