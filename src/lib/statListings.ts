import { parseRatePerSqft, type Warehouse } from '@/services/warehouseAPI';

/**
 * Which listings count towards a computed figure: a rent or size range, a
 * share, a median. Land, plots and build-to-suit sites have no building to
 * measure, and a listing whose monthly rent (rate x the card's size) is under
 * MIN_MONTHLY_RENT is a shop or a room rather than warehouse stock. Both stay
 * in listing counts and grids. A listing with no parsed rate or size has no
 * known rent and is not excluded on that ground.
 *
 * Mirrored as countsInStats in WareOnGo-Website-Backend services/micromarketService.js,
 * which applies the same rule to every figure it derives. Change both together.
 */
export const MIN_MONTHLY_RENT = 70_000;

const UNBUILT = /\b(land|plot|bts)\b|build[\s-]*to[\s-]*suit/i;

export const countsInStats = ({ warehouseType, rate, size }: {
  warehouseType?: string | null; rate: number | null; size?: number | null;
}) => !UNBUILT.test(warehouseType ?? '')
  && (rate === null || typeof size !== 'number' || size <= 100 || rate * size >= MIN_MONTHLY_RENT);

/** The same rule over an API listing. */
export const warehouseCountsInStats = (w: Pick<Warehouse, 'warehouseType' | 'ratePerSqft' | 'totalSpaceSqft'>) =>
  countsInStats({ warehouseType: w.warehouseType, rate: parseRatePerSqft(w.ratePerSqft),
    size: Array.isArray(w.totalSpaceSqft) ? w.totalSpaceSqft[0] : w.totalSpaceSqft });
