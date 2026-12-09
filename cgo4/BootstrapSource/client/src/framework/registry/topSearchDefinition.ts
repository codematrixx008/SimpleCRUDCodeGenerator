/** Stable optional module-registration contract. The Search feature imports this, not vice versa. */
export type TopSearchDefinition =
  | { kind: 'gridId'; gridId: number; searchFields?: readonly number[] }
  | { kind: 'normal'; searchFields?: readonly string[] };
