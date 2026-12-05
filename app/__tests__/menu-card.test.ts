import { menuSections } from '@/lib/menu-card';

test('groups the drink list for the menu, zero-proof last, supplies left off', () => {
  expect(
    menuSections([
      { name: 'Hennessy VS', category: 'Cognac' },
      { name: 'Margarita', category: 'Cocktail' },
      { name: 'Prosecco', category: 'Sparkling' },
      { name: 'Virgin mojito (mocktail)', category: null },
      { name: 'Topo Chico', category: 'Non-alcoholic' },
      { name: 'Tonic water', category: 'Mixer' },
      { name: 'Limes', category: 'Garnish' },
      { name: 'Party punch', category: 'Other' },
      { name: 'hennessy vs', category: 'Cognac' },
    ]),
  ).toEqual([
    { title: 'Cocktails', names: ['Margarita'] },
    { title: 'Spirits', names: ['Hennessy VS'] },
    { title: 'Wine and bubbly', names: ['Prosecco'] },
    { title: 'More drinks', names: ['Party punch'] },
    { title: 'Zero-proof', names: ['Virgin mojito (mocktail)', 'Topo Chico'] },
  ]);
});
