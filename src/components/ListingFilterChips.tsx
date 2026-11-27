import { X } from 'lucide-react';
import { micromarketsForCity, selectedAreaPresets, type WarehouseFilters } from '@/lib/listingSearch';

/** Shared geometry for live filters and the pending location route. */
export default function ListingFilterChips({ filters, onRemove, onClear }: {
  filters: WarehouseFilters;
  onRemove?: (reset: Partial<WarehouseFilters>) => void;
  onClear?: () => void;
}) {
  const ranges = selectedAreaPresets(filters);
  const activeChips: { id: string; label: string; reset: Partial<WarehouseFilters> }[] = [
    ...(filters.state ? [{ id: 'state', label: `State: ${filters.state}`, reset: { state: '' } }] : []),
    ...(filters.city ? [{ id: 'city', label: `City: ${filters.city}`, reset: { city: '', micromarket: '' } }] : []),
    ...(filters.micromarket ? [{ id: 'micromarket',
      label: micromarketsForCity(filters.city).find(market => market.slug === filters.micromarket)?.canonical ?? filters.micromarket,
      reset: { micromarket: '' } }] : []),
    ...filters.warehouseTypes.map(type => ({ id: `type-${type}`, label: type,
      reset: { warehouseTypes: filters.warehouseTypes.filter(value => value !== type) } })),
    ...(filters.fireCompliance === 'yes' ? [{ id: 'fire', label: 'Fire NOC required', reset: { fireCompliance: '' } }] : []),
    ...ranges.map(range => ({ id: `area-${range.value}`, label: `${range.label} sq ft`,
      reset: { areaRanges: ranges.filter(value => value !== range).map(value => value.value), minSqft: 0, maxSqft: 100000 } })),
    ...(!ranges.length && (filters.minSqft > 0 || filters.maxSqft < 100000) ? [{
      id: 'area',
      label: filters.maxSqft >= 100000 ? `${filters.minSqft.toLocaleString('en-IN')}+ sq ft`
        : `${filters.minSqft.toLocaleString('en-IN')}–${filters.maxSqft.toLocaleString('en-IN')} sq ft`,
      reset: { areaRanges: [], minSqft: 0, maxSqft: 100000 },
    }] : []),
  ];

  if (!activeChips.length) return null;
  return (
    <div role="group" aria-label="Active filters" className="-mx-1.5 mb-5 flex flex-nowrap items-center gap-2 overflow-x-auto overscroll-x-contain scroll-px-1.5 px-1.5 py-1.5 [scrollbar-width:thin]">
      <span className="mr-1 shrink-0 whitespace-nowrap text-sm text-wareongo-slate">Filtering by</span>
      {activeChips.map(chip => <button key={chip.id} type="button" disabled={!onRemove} onClick={() => onRemove?.(chip.reset)}
        aria-label={`Remove ${chip.label} filter`}
        className="inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-ui-outline bg-transparent px-3 text-sm text-wareongo-blue hover:border-ui-outline hover:bg-ui-tint">
        {chip.label}<X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      </button>)}
      <button type="button" onClick={onClear} disabled={!onClear}
        className="inline-flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 text-sm text-wareongo-slate transition-colors hover:text-wareongo-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wareongo-blue">
        <X className="w-4 h-4" aria-hidden="true" />Clear all
      </button>
    </div>
  );
}
