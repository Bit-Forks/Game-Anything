export const modules = {
  knowledge: ['find recipe', 'Find sourced production recipes and generate editable tool inputs.'],
  npc: ['run replay', 'Simulate behavior trees, navigation, group tactics and story triggers.'],
  liveops: [
    'ingest report preview apply rollback active history',
    'Analyze private events or stage a versioned economy calendar.',
  ],
  backend: ['serve', 'Start account, save, score, guild and trade services on loopback.'],
  collab: [
    'snapshot send check apply undo build',
    'Exchange reviewed assets and build dependency-aware releases.',
  ],
};
export const workshopCommands = Object.fromEntries(
  Object.entries(modules).map(([key, [actions, description]]) => [
    key,
    [
      '<action>',
      description,
      key === 'collab' ? 'input= dir= out= packet= json' : 'input= dir= out= json',
      actions +
        '. Pass --input FILE for JSON, --out FILE for a new receipt. Use --dir for private state or the collaboration project.',
    ],
  ]),
);
