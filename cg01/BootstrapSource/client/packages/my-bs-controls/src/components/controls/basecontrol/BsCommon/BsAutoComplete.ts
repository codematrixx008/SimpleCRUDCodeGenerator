/** Browser autofill hints; preserves standard HTML semantic tokens. */
export type BsAutoComplete = string;

/** Compatibility fallback for business controls without an authored preference. */
export const BS_DEFAULT_AUTO_COMPLETE: BsAutoComplete = 'off';

/** Temporary search, filter, picker and editor utility inputs never inherit business autofill. */
export const BS_INTERNAL_AUTO_COMPLETE: BsAutoComplete = 'off';

/** An explicitly supplied token wins; undefined means inherit. */
export function resolveBsAutoComplete(
    control?: BsAutoComplete,
    schema?: BsAutoComplete,
    scopedDefault?: BsAutoComplete,
): BsAutoComplete {
    return control ?? schema ?? scopedDefault ?? BS_DEFAULT_AUTO_COMPLETE;
}
