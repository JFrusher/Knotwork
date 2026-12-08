/**
 * The public family photo list: the usual order for the group shots, built
 * from who is in each family. Each family's own shots first, so they can leave
 * once done; both families together last.
 */
export interface Family {
  /** Whose family, as the couple call that partner. */
  name: string;
  parents: boolean;
  siblings: boolean;
  grandparents: boolean;
}

export function photoList(one: Family, other: Family, party: boolean): string[] {
  const own = ({ name, parents, siblings, grandparents }: Family) => [
    ...(parents ? [`The couple with ${name}'s parents`] : []),
    ...(parents && siblings ? [`The couple with ${name}'s parents and siblings`] : []),
    ...(siblings && !parents ? [`The couple with ${name}'s siblings`] : []),
    ...(grandparents ? [`The couple with ${name}'s grandparents`] : []),
    `The couple with ${name}'s whole family`,
  ];
  return [
    ...own(one),
    ...own(other),
    ...(one.parents && other.parents ? ["The couple with both sets of parents"] : []),
    "The couple with both families",
    ...(party ? ["The couple with the wedding party"] : []),
    "Everyone",
  ];
}
