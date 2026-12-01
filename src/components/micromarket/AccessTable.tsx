import type { AccessRow } from '@/data/editorial';
import { PANEL } from './tokens';

/**
 * Distances to the access points that matter for a warehouse, as authored: rows
 * keep their order and distances are text ("about 8 km"), never recomputed.
 * The caption is the visible source note, so it is not screen-reader only like
 * SpecTable's. Under 640px each row becomes a card (styles in ui.css); the
 * table stays in the DOM for crawlers and assistive technology.
 */
const AccessTable = ({ rows, caption }: { rows: AccessRow[]; caption?: string | null }) => (
  <div className={`access-table-panel mt-6 overflow-hidden ${PANEL}`}>
    <table className="access-table ui-table text-left">
      {caption && <caption>{caption}</caption>}
      <thead>
        <tr>
          <th scope="col" className="w-[22%]">Access point</th>
          <th scope="col" className="w-[34%]">Nearest</th>
          <th scope="col" className="w-[14%]">Distance</th>
          <th scope="col">Why it matters</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            <th scope="row" className="align-top">{row.point}</th>
            <td className="access-table__nearest align-top">{row.nearest}</td>
            <td className="access-table__distance align-top">{row.distance}</td>
            <td className="access-table__why align-top">{row.why}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export default AccessTable;
