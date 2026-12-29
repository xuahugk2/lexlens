import type { FacetsResponse } from '@shared/contracts';
import type { PageState } from '../lib/url-state';
import { BodyFilter } from './filters/BodyFilter';
import { DateFilter } from './filters/DateFilter';
import { ScopeFilter } from './filters/ScopeFilter';
import { SortMenu } from './filters/SortMenu';
import { StatusFilter } from './filters/StatusFilter';
import { TypeFilter } from './TypeFilter';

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
  const activeCount = [
    state.scope,
    state.typeId,
    state.issuingBody,
    state.issuedFrom || state.issuedTo,
    state.status,
  ].filter(Boolean).length;

  return (
    <section className="filter-panel" inert={inert} aria-label="Library filters">
      <div className="filter-panel-heading">
        <div>
          <span className="section-kicker">REFINE YOUR LIBRARY</span>
          <h2>Find the right document</h2>
        </div>
        {activeCount > 0 && <span className="active-filter-count">{activeCount} active</span>}
      </div>
      <div className="filter-row" role="group" aria-label="Filters">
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
    </section>
  );
}
