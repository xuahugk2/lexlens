import type { FacetsResponse } from '@shared/contracts';
import type { PageState } from '../lib/url-state';
import { BodyFilter } from './filters/BodyFilter';
import { DateFilter } from './filters/DateFilter';
import { ScopeFilter } from './filters/ScopeFilter';
import { SortMenu } from './filters/SortMenu';
import { StatusFilter } from './filters/StatusFilter';
import { TypeFilter } from './TypeFilter';

/** Filter chips on the left; the sort menu on the right once there is a query to rank. */
export function FilterRow({
  state,
  facets,
  inert,
  onChange,
}: {
  state: PageState;
  facets: FacetsResponse | undefined;
  inert?: boolean;
  onChange: (patch: Partial<PageState>) => void;
}) {
  return (
    <div className="filter-row" inert={inert} role="group" aria-label="Filters">
      <ScopeFilter value={state.scope} onChange={(scope) => onChange({ scope })} />
      <TypeFilter
        types={facets?.types ?? []}
        selectedId={state.typeId}
        onChange={(typeId) => onChange({ typeId })}
      />
      <BodyFilter
        bodies={facets?.issuingBodies ?? []}
        value={state.issuingBody}
        onChange={(issuingBody) => onChange({ issuingBody })}
      />
      <DateFilter
        key={`${state.issuedFrom ?? ''}|${state.issuedTo ?? ''}`}
        from={state.issuedFrom}
        to={state.issuedTo}
        onChange={onChange}
      />
      <StatusFilter value={state.status} onChange={(status) => onChange({ status })} />
      {state.q.trim() !== '' && (
        <div className="filter-sort">
          <SortMenu
            value={state.sort ?? 'relevance'}
            onChange={(sort) => onChange({ sort: sort === 'relevance' ? undefined : sort })}
          />
        </div>
      )}
    </div>
  );
}
