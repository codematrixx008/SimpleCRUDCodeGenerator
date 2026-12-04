import type {BsPreviewMetric} from './types';
export function BsRecordPreviewSummary({metrics}:{metrics:BsPreviewMetric[]}){return <dl>{metrics.map(metric=><div key={metric.key}><dt>{metric.label}</dt><dd>{metric.value}{metric.unit?` ${metric.unit}`:''}</dd></div>)}</dl>;}
