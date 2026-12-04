// Local recipe list for "What can I make?". Works offline. Classic recipes, short steps.
// Ingredient keys point at INGREDIENTS below, which say how each one is matched to the bar.

export type IngredientKind = 'spirit' | 'liqueur' | 'mixer' | 'pantry';
export type Ingredient = {
  label: string;
  kind: IngredientKind;
  /** spirit: bar categories that count (lowercase). */
  categories?: string[];
  /** liqueur / spirit: bottle names that count (lowercase words). */
  names?: string[];
};

// Pantry items are assumed to be in the kitchen. Mixers are not: a missing mixer shows as "Need".
export const INGREDIENTS = {
  cognac: { label: 'cognac', kind: 'spirit', categories: ['cognac', 'brandy'] },
  whiskey: { label: 'whiskey', kind: 'spirit', categories: ['whiskey', 'whisky', 'bourbon', 'scotch', 'rye', 'irish whiskey'] },
  tequila: { label: 'tequila', kind: 'spirit', categories: ['tequila'] },
  mezcal: { label: 'mezcal', kind: 'spirit', categories: ['mezcal'] },
  vodka: { label: 'vodka', kind: 'spirit', categories: ['vodka'] },
  gin: { label: 'gin', kind: 'spirit', categories: ['gin'] },
  rum: { label: 'rum', kind: 'spirit', categories: ['rum'] },
  champagne: { label: 'champagne', kind: 'spirit', categories: ['champagne', 'sparkling', 'prosecco', 'sparkling wine'] },
  prosecco: { label: 'prosecco', kind: 'spirit', categories: ['sparkling', 'prosecco', 'champagne', 'sparkling wine'] },
  redWine: { label: 'red wine', kind: 'spirit', categories: ['wine', 'red wine'] },
  beer: { label: 'beer', kind: 'spirit', categories: ['beer'] },

  tripleSec: { label: 'orange liqueur', kind: 'liqueur', names: ['triple sec', 'cointreau', 'grand marnier', 'curacao', 'curaçao'] },
  coffeeLiqueur: { label: 'coffee liqueur', kind: 'liqueur', names: ['coffee liqueur', 'kahlua', 'kahlúa', 'mr black', 'tia maria'] },
  irishCream: { label: 'Irish cream', kind: 'liqueur', names: ['baileys', 'irish cream'] },
  amaretto: { label: 'amaretto', kind: 'liqueur', names: ['amaretto', 'disaronno'] },
  campari: { label: 'Campari', kind: 'liqueur', names: ['campari'] },
  aperol: { label: 'Aperol', kind: 'liqueur', names: ['aperol'] },
  sweetVermouth: { label: 'sweet vermouth', kind: 'liqueur', names: ['sweet vermouth', 'rosso', 'carpano', 'cocchi'] },
  dryVermouth: { label: 'dry vermouth', kind: 'liqueur', names: ['dry vermouth', 'dolin dry', 'noilly'] },
  elderflower: { label: 'elderflower liqueur', kind: 'liqueur', names: ['st-germain', 'st germain', 'elderflower'] },
  maraschino: { label: 'maraschino liqueur', kind: 'liqueur', names: ['maraschino', 'luxardo'] },
  cremeDeCacao: { label: 'crème de cacao', kind: 'liqueur', names: ['cacao'] },
  cremeDeMenthe: { label: 'crème de menthe', kind: 'liqueur', names: ['menthe'] },
  cassis: { label: 'crème de cassis', kind: 'liqueur', names: ['cassis'] },
  chartreuse: { label: 'green Chartreuse', kind: 'liqueur', names: ['chartreuse'] },
  absinthe: { label: 'absinthe', kind: 'liqueur', names: ['absinthe', 'pernod', 'herbsaint'] },

  gingerBeer: { label: 'ginger beer', kind: 'mixer' },
  gingerAle: { label: 'ginger ale', kind: 'mixer' },
  tonic: { label: 'tonic water', kind: 'mixer' },
  cola: { label: 'cola', kind: 'mixer' },
  cranberry: { label: 'cranberry juice', kind: 'mixer' },
  orangeJuice: { label: 'orange juice', kind: 'mixer' },
  pineapple: { label: 'pineapple juice', kind: 'mixer' },
  grapefruitSoda: { label: 'grapefruit soda', kind: 'mixer' },
  grapefruitJuice: { label: 'grapefruit juice', kind: 'mixer' },
  tomato: { label: 'tomato juice', kind: 'mixer' },
  coconutCream: { label: 'coconut cream', kind: 'mixer' },
  espresso: { label: 'espresso', kind: 'mixer' },
  cream: { label: 'cream', kind: 'mixer' },
  hotChocolate: { label: 'milk and cocoa', kind: 'mixer' },
  grenadine: { label: 'grenadine', kind: 'mixer' },
  lemonade: { label: 'lemonade', kind: 'mixer' },
  icedTea: { label: 'iced tea', kind: 'mixer' },
  appleCider: { label: 'apple cider', kind: 'mixer' },
  peach: { label: 'peach purée', kind: 'mixer' },
  orgeat: { label: 'orgeat (almond syrup)', kind: 'mixer' },
  passionFruit: { label: 'passion fruit juice', kind: 'mixer' },
  gingerSyrup: { label: 'ginger syrup', kind: 'mixer' },
  jalapeno: { label: 'jalapeño', kind: 'mixer' },
  blackberries: { label: 'blackberries', kind: 'mixer' },
  cucumber: { label: 'cucumber', kind: 'mixer' },
  watermelon: { label: 'watermelon', kind: 'mixer' },
  mullingSpices: { label: 'mulling spices', kind: 'mixer' },
  rosemary: { label: 'rosemary', kind: 'mixer' },

  hotCoffee: { label: 'hot coffee', kind: 'pantry' },
  ice: { label: 'ice', kind: 'pantry' },
  lime: { label: 'lime', kind: 'pantry' },
  lemon: { label: 'lemon', kind: 'pantry' },
  orange: { label: 'orange', kind: 'pantry' },
  sugar: { label: 'simple syrup', kind: 'pantry' },
  honey: { label: 'honey', kind: 'pantry' },
  salt: { label: 'salt', kind: 'pantry' },
  soda: { label: 'soda water', kind: 'pantry' },
  water: { label: 'hot water', kind: 'pantry' },
  mint: { label: 'mint', kind: 'pantry' },
  bitters: { label: 'bitters', kind: 'pantry' },
  cherry: { label: 'cherry', kind: 'pantry' },
} satisfies Record<string, Ingredient>;

export type IngredientKey = keyof typeof INGREDIENTS;

export type Recipe = {
  id: string;
  name: string;
  minutes: number;
  glass: string;
  ingredients: IngredientKey[];
  steps: string;
  /** No alcohol at all. */
  mocktail: boolean;
};

const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const c = (name: string, minutes: number, glass: string, ingredients: IngredientKey[], steps: string): Recipe => ({ id: slug(name), name, minutes, glass, ingredients, steps, mocktail: false });
const m = (name: string, minutes: number, glass: string, ingredients: IngredientKey[], steps: string): Recipe => ({ id: slug(name), name, minutes, glass, ingredients, steps, mocktail: true });

export const RECIPES: Recipe[] = [
  // Whiskey
  c('Old Fashioned', 3, 'Rocks', ['whiskey', 'sugar', 'bitters', 'orange', 'ice'], 'Stir whiskey, syrup and bitters with ice. Strain over a big cube. Twist of orange.'),
  c('Manhattan', 3, 'Coupe', ['whiskey', 'sweetVermouth', 'bitters', 'cherry'], 'Stir with ice. Strain. Add a cherry.'),
  c('Whiskey Sour', 3, 'Rocks', ['whiskey', 'lemon', 'sugar', 'ice'], 'Shake with ice. Strain over fresh ice.'),
  c('Whiskey Highball', 1, 'Highball', ['whiskey', 'soda', 'ice'], 'Pour whiskey over ice. Top with soda water.'),
  c('Mint Julep', 4, 'Julep cup', ['whiskey', 'mint', 'sugar', 'ice'], 'Press mint with syrup. Add whiskey and crushed ice. Stir.'),
  c('Boulevardier', 3, 'Rocks', ['whiskey', 'campari', 'sweetVermouth', 'ice'], 'Stir equal parts with ice. Strain over a big cube.'),
  c('Irish Coffee', 5, 'Mug', ['whiskey', 'hotCoffee', 'sugar', 'cream'], 'Stir whiskey and syrup into hot coffee. Float lightly whipped cream.'),
  c('Hot Toddy', 4, 'Mug', ['whiskey', 'honey', 'lemon', 'water'], 'Stir honey into hot water. Add whiskey and lemon.'),
  c('Penicillin', 4, 'Rocks', ['whiskey', 'lemon', 'honey', 'gingerSyrup', 'ice'], 'Shake with ice. Strain over fresh ice.'),
  c('Rob Roy', 3, 'Coupe', ['whiskey', 'sweetVermouth', 'bitters'], 'Stir with ice. Strain into a chilled glass.'),
  c('Gold Rush', 3, 'Rocks', ['whiskey', 'honey', 'lemon', 'ice'], 'Shake with ice. Strain over a big cube.'),
  c('Ward Eight', 3, 'Coupe', ['whiskey', 'lemon', 'orangeJuice', 'grenadine'], 'Shake with ice. Strain.'),
  c('Whiskey Ginger', 1, 'Highball', ['whiskey', 'gingerAle', 'ice'], 'Pour over ice. Top with ginger ale.'),
  c('Godfather', 2, 'Rocks', ['whiskey', 'amaretto', 'ice'], 'Stir over ice.'),
  c('Sazerac', 4, 'Rocks', ['whiskey', 'sugar', 'bitters', 'absinthe'], 'Rinse the glass with absinthe. Stir the rest with ice and strain in.'),

  // Cognac
  c('Sidecar', 3, 'Coupe', ['cognac', 'tripleSec', 'lemon'], 'Shake with ice. Strain into a chilled glass.'),
  c('Cognac and Ginger', 2, 'Highball', ['cognac', 'gingerBeer', 'lime', 'ice'], 'Pour cognac over ice. Top with ginger beer. Squeeze of lime.'),
  c('French Connection', 1, 'Rocks', ['cognac', 'amaretto', 'ice'], 'Stir over ice.'),
  c('Vieux Carré', 4, 'Rocks', ['cognac', 'whiskey', 'sweetVermouth', 'bitters', 'ice'], 'Stir with ice. Strain over a big cube.'),
  c('Brandy Alexander', 3, 'Coupe', ['cognac', 'cremeDeCacao', 'cream'], 'Shake hard with ice. Strain.'),
  c('Between the Sheets', 3, 'Coupe', ['cognac', 'rum', 'tripleSec', 'lemon'], 'Shake with ice. Strain.'),
  c('Champagne Cocktail', 2, 'Flute', ['champagne', 'sugar', 'bitters', 'cognac'], 'Bitters and syrup in the flute, a splash of cognac, top with champagne.'),
  c('Cognac Sour', 3, 'Rocks', ['cognac', 'lemon', 'sugar', 'ice'], 'Shake with ice. Strain over fresh ice.'),
  c('Stinger', 2, 'Coupe', ['cognac', 'cremeDeMenthe'], 'Stir with ice. Strain.'),

  // Tequila and mezcal
  c('Margarita', 3, 'Coupe', ['tequila', 'tripleSec', 'lime', 'salt'], 'Shake with ice. Strain into a salt-rimmed glass.'),
  c('Paloma', 3, 'Highball', ['tequila', 'grapefruitSoda', 'lime', 'salt', 'ice'], 'Tequila and lime over ice. Top with grapefruit soda. Pinch of salt.'),
  c('Tequila Sunrise', 2, 'Highball', ['tequila', 'orangeJuice', 'grenadine', 'ice'], 'Tequila and orange juice over ice. Pour grenadine down the side.'),
  c('Ranch Water', 1, 'Highball', ['tequila', 'lime', 'soda', 'ice'], 'Tequila and lime over ice. Top with soda water.'),
  c("Tommy's Margarita", 3, 'Rocks', ['tequila', 'lime', 'sugar', 'ice'], 'Shake with ice. Strain over fresh ice.'),
  c('Spicy Margarita', 4, 'Rocks', ['tequila', 'lime', 'sugar', 'jalapeno', 'ice'], 'Press two jalapeño slices. Shake with the rest and ice. Strain over ice.'),
  c('El Diablo', 3, 'Highball', ['tequila', 'cassis', 'gingerBeer', 'lime', 'ice'], 'Tequila, cassis and lime over ice. Top with ginger beer.'),
  c('Batanga', 2, 'Highball', ['tequila', 'cola', 'lime', 'salt', 'ice'], 'Salt the rim. Tequila and lime over ice. Top with cola.'),
  c('Tequila Mule', 2, 'Mug', ['tequila', 'gingerBeer', 'lime', 'ice'], 'Tequila and lime over ice. Top with ginger beer.'),
  c('Frozen Margarita', 5, 'Coupe', ['tequila', 'tripleSec', 'lime', 'sugar', 'ice'], 'Blend with a cup of ice until smooth.'),
  c('Mezcal Negroni', 3, 'Rocks', ['mezcal', 'campari', 'sweetVermouth', 'ice'], 'Stir equal parts with ice. Strain over a big cube.'),
  c('Oaxaca Old Fashioned', 3, 'Rocks', ['tequila', 'mezcal', 'sugar', 'bitters', 'ice'], 'Stir with ice. Strain over a big cube. Orange twist.'),
  c('Mezcal Mule', 2, 'Mug', ['mezcal', 'gingerBeer', 'lime', 'ice'], 'Mezcal and lime over ice. Top with ginger beer.'),

  // Vodka
  c('Moscow Mule', 2, 'Mug', ['vodka', 'gingerBeer', 'lime', 'ice'], 'Vodka and lime over ice. Top with ginger beer.'),
  c('Cosmopolitan', 3, 'Coupe', ['vodka', 'tripleSec', 'cranberry', 'lime'], 'Shake with ice. Strain.'),
  c('Espresso Martini', 4, 'Coupe', ['vodka', 'coffeeLiqueur', 'espresso'], 'Shake hard with ice. Strain. Three coffee beans on top.'),
  c('Vodka Martini', 3, 'Coupe', ['vodka', 'dryVermouth'], 'Stir with ice. Strain. Lemon twist.'),
  c('Bloody Mary', 4, 'Highball', ['vodka', 'tomato', 'lemon', 'salt', 'ice'], 'Roll with ice between two glasses. Season to taste.'),
  c('Screwdriver', 1, 'Highball', ['vodka', 'orangeJuice', 'ice'], 'Pour over ice and stir.'),
  c('Cape Codder', 1, 'Highball', ['vodka', 'cranberry', 'lime', 'ice'], 'Pour over ice. Squeeze of lime.'),
  c('Sea Breeze', 2, 'Highball', ['vodka', 'cranberry', 'grapefruitJuice', 'ice'], 'Pour over ice and stir.'),
  c('White Russian', 2, 'Rocks', ['vodka', 'coffeeLiqueur', 'cream', 'ice'], 'Vodka and coffee liqueur over ice. Float the cream.'),
  c('Black Russian', 1, 'Rocks', ['vodka', 'coffeeLiqueur', 'ice'], 'Stir over ice.'),
  c('Lemon Drop', 3, 'Coupe', ['vodka', 'tripleSec', 'lemon', 'sugar'], 'Shake with ice. Strain into a sugar-rimmed glass.'),
  c('Vodka Soda', 1, 'Highball', ['vodka', 'soda', 'lime', 'ice'], 'Vodka over ice. Top with soda water. Lime wedge.'),
  c('Kamikaze', 2, 'Coupe', ['vodka', 'tripleSec', 'lime'], 'Shake with ice. Strain.'),
  c('Greyhound', 1, 'Highball', ['vodka', 'grapefruitJuice', 'ice'], 'Pour over ice and stir.'),

  // Gin
  c('Gin and Tonic', 1, 'Highball', ['gin', 'tonic', 'lime', 'ice'], 'Gin over ice. Top with tonic. Lime wedge.'),
  c('Negroni', 3, 'Rocks', ['gin', 'campari', 'sweetVermouth', 'ice'], 'Stir equal parts with ice. Strain over a big cube.'),
  c('Martini', 3, 'Coupe', ['gin', 'dryVermouth'], 'Stir with ice. Strain. Olive or lemon twist.'),
  c('Gimlet', 3, 'Coupe', ['gin', 'lime', 'sugar'], 'Shake with ice. Strain.'),
  c('Tom Collins', 3, 'Highball', ['gin', 'lemon', 'sugar', 'soda', 'ice'], 'Shake gin, lemon and syrup. Strain over ice. Top with soda.'),
  c('French 75', 3, 'Flute', ['gin', 'lemon', 'sugar', 'champagne'], 'Shake gin, lemon and syrup. Strain into a flute. Top with champagne.'),
  c("Bee's Knees", 3, 'Coupe', ['gin', 'honey', 'lemon'], 'Shake with ice. Strain.'),
  c('Aviation', 3, 'Coupe', ['gin', 'maraschino', 'lemon'], 'Shake with ice. Strain.'),
  c('Southside', 3, 'Coupe', ['gin', 'lime', 'sugar', 'mint'], 'Shake with mint and ice. Strain.'),
  c('Last Word', 3, 'Coupe', ['gin', 'chartreuse', 'maraschino', 'lime'], 'Shake equal parts with ice. Strain.'),
  c('Gin Fizz', 3, 'Highball', ['gin', 'lemon', 'sugar', 'soda'], 'Shake gin, lemon and syrup. Strain. Top with soda water.'),
  c('Bramble', 3, 'Rocks', ['gin', 'lemon', 'sugar', 'blackberries', 'ice'], 'Shake gin, lemon and syrup. Pour over crushed ice. Press blackberries on top.'),

  // Rum
  c('Mojito', 4, 'Highball', ['rum', 'mint', 'lime', 'sugar', 'soda', 'ice'], 'Press mint with lime and syrup. Add rum and ice. Top with soda.'),
  c('Daiquiri', 3, 'Coupe', ['rum', 'lime', 'sugar'], 'Shake with ice. Strain.'),
  c("Dark 'n' Stormy", 2, 'Highball', ['rum', 'gingerBeer', 'lime', 'ice'], 'Ginger beer over ice. Float the rum. Lime wedge.'),
  c('Piña Colada', 5, 'Hurricane', ['rum', 'pineapple', 'coconutCream', 'ice'], 'Blend with ice until smooth.'),
  c('Cuba Libre', 1, 'Highball', ['rum', 'cola', 'lime', 'ice'], 'Rum and lime over ice. Top with cola.'),
  c('Mai Tai', 4, 'Rocks', ['rum', 'tripleSec', 'orgeat', 'lime', 'ice'], 'Shake with ice. Pour over crushed ice. Mint sprig.'),
  c('Painkiller', 4, 'Hurricane', ['rum', 'pineapple', 'orangeJuice', 'coconutCream', 'ice'], 'Shake with ice. Pour into the glass. Grate nutmeg on top.'),
  c('Rum Punch', 5, 'Punch bowl', ['rum', 'pineapple', 'orangeJuice', 'lime', 'grenadine', 'ice'], 'Stir in a bowl with ice. Serves a group.'),
  c('Hurricane', 4, 'Hurricane', ['rum', 'passionFruit', 'orangeJuice', 'lime', 'grenadine', 'ice'], 'Shake with ice. Pour over fresh ice.'),

  // Sparkling and wine
  c('Mimosa', 1, 'Flute', ['champagne', 'orangeJuice'], 'Half orange juice, top with champagne.'),
  c('Bellini', 2, 'Flute', ['prosecco', 'peach'], 'Peach purée in the flute. Top slowly with prosecco.'),
  c('Aperol Spritz', 2, 'Wine glass', ['aperol', 'prosecco', 'soda', 'ice'], 'Prosecco, then Aperol, then a splash of soda over ice. Orange slice.'),
  c('Kir Royale', 1, 'Flute', ['champagne', 'cassis'], 'A little cassis in the flute. Top with champagne.'),
  c('Hugo Spritz', 2, 'Wine glass', ['prosecco', 'elderflower', 'mint', 'soda', 'ice'], 'Elderflower and mint over ice. Prosecco, then a splash of soda.'),
  c('Sangria', 10, 'Pitcher', ['redWine', 'orangeJuice', 'cognac', 'orange', 'sugar', 'ice'], 'Stir in a pitcher with sliced fruit. Rest 1 hour if you can. Serve over ice.'),
  c('Red Wine Spritzer', 1, 'Wine glass', ['redWine', 'soda', 'ice'], 'Wine over ice. Top with soda water.'),
  c('Mulled Wine', 20, 'Mug', ['redWine', 'mullingSpices', 'orange', 'honey'], 'Warm gently with spices, orange and honey. Do not boil.'),
  c('Michelada', 3, 'Pint', ['beer', 'lime', 'tomato', 'salt', 'ice'], 'Salt the rim. Lime and tomato juice over ice. Top with cold beer.'),

  // Liqueurs
  c('Baileys Hot Chocolate', 10, 'Mug', ['irishCream', 'hotChocolate'], 'Make hot chocolate. Stir in Baileys. Makes 4 in 10 minutes.'),
  c('Amaretto Sour', 3, 'Rocks', ['amaretto', 'lemon', 'sugar', 'ice'], 'Shake with ice. Strain over fresh ice.'),
  c('Mudslide', 4, 'Rocks', ['vodka', 'coffeeLiqueur', 'irishCream', 'cream', 'ice'], 'Shake with ice. Strain over fresh ice.'),
  c('B-52', 3, 'Shot', ['coffeeLiqueur', 'irishCream', 'tripleSec'], 'Layer slowly over a spoon: coffee liqueur, Irish cream, orange liqueur.'),
  c('Baileys on the Rocks', 1, 'Rocks', ['irishCream', 'ice'], 'Pour over ice.'),
  c('Campari Soda', 1, 'Highball', ['campari', 'soda', 'ice'], 'Campari over ice. Top with soda water.'),
  c('Americano', 2, 'Highball', ['campari', 'sweetVermouth', 'soda', 'ice'], 'Campari and vermouth over ice. Top with soda water.'),

  // Mocktails (no alcohol)
  m('Virgin Mojito', 3, 'Highball', ['lime', 'mint', 'sugar', 'soda', 'ice'], 'Press mint with lime and syrup. Add ice. Top with soda.'),
  m('Shirley Temple', 1, 'Highball', ['gingerAle', 'grenadine', 'cherry', 'ice'], 'Ginger ale over ice. A splash of grenadine. Cherry on top.'),
  m('Arnold Palmer', 1, 'Highball', ['icedTea', 'lemonade', 'ice'], 'Half iced tea, half lemonade, over ice.'),
  m('Virgin Mary', 3, 'Highball', ['tomato', 'lemon', 'salt', 'ice'], 'Season tomato juice with lemon and salt. Pour over ice.'),
  m('Ginger Lime Fizz', 1, 'Highball', ['gingerBeer', 'lime', 'ice'], 'Ginger beer over ice. Big squeeze of lime.'),
  m('Cranberry Spritz', 1, 'Wine glass', ['cranberry', 'soda', 'lime', 'ice'], 'Cranberry over ice. Top with soda water.'),
  m('Grapefruit Fizz', 1, 'Highball', ['grapefruitSoda', 'lime', 'salt', 'ice'], 'Salt the rim. Grapefruit soda and lime over ice.'),
  m('Cucumber Cooler', 3, 'Highball', ['cucumber', 'lime', 'sugar', 'soda', 'ice'], 'Press cucumber with lime and syrup. Add ice. Top with soda.'),
  m('Virgin Piña Colada', 5, 'Hurricane', ['pineapple', 'coconutCream', 'ice'], 'Blend with ice until smooth.'),
  m('Sparkling Lemonade', 1, 'Highball', ['lemonade', 'soda', 'mint', 'ice'], 'Lemonade over ice. Top with soda. Mint sprig.'),
  m('Hot Chocolate', 8, 'Mug', ['hotChocolate'], 'Warm the milk. Whisk in cocoa and sugar.'),
  m('Espresso Tonic', 2, 'Highball', ['espresso', 'tonic', 'ice'], 'Tonic over ice. Pour the espresso slowly on top.'),
  m('Pineapple Ginger Punch', 3, 'Punch bowl', ['pineapple', 'gingerAle', 'lime', 'ice'], 'Stir in a bowl with ice. Serves a group.'),
  m('Orange Sunrise', 1, 'Highball', ['orangeJuice', 'grenadine', 'soda', 'ice'], 'Orange juice and soda over ice. Grenadine down the side.'),
  m('Honey Lemon Toddy', 3, 'Mug', ['honey', 'lemon', 'water'], 'Stir honey and lemon into hot water.'),
  m('Roy Rogers', 1, 'Highball', ['cola', 'grenadine', 'cherry', 'ice'], 'Cola over ice. A splash of grenadine. Cherry on top.'),
  m('Apple Cider Spritz', 1, 'Wine glass', ['appleCider', 'soda', 'ice'], 'Cider over ice. Top with soda water.'),
  m('Mint Lemonade', 2, 'Highball', ['lemonade', 'mint', 'ice'], 'Press mint gently. Add lemonade and ice.'),
  m('Cranberry Mule', 2, 'Mug', ['cranberry', 'gingerBeer', 'lime', 'ice'], 'Cranberry and lime over ice. Top with ginger beer.'),
  m('Grapefruit Rosemary Spritz', 2, 'Wine glass', ['grapefruitJuice', 'rosemary', 'soda', 'ice'], 'Grapefruit juice over ice with a rosemary sprig. Top with soda.'),
  m('Tonic and Lime', 1, 'Highball', ['tonic', 'lime', 'ice'], 'Tonic over ice. Big squeeze of lime.'),
  m('Watermelon Agua Fresca', 5, 'Pitcher', ['watermelon', 'lime', 'sugar'], 'Blend watermelon with cold water, lime and a little syrup. Strain. Serve cold.'),
];
