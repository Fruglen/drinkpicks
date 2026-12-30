// Standard bar specs for one drink, in US fluid ounces (bitters in dashes), for the batch
// calculator. Classic, widely published measures. Ice and garnish are left out.
// lime / lemon = fresh juice, sugar = simple syrup (1:1), honey = honey syrup (1:1).
import type { IngredientKey } from './recipes';

export type Measure = { key: IngredientKey; oz?: number; dashes?: number };

const s = (...parts: [IngredientKey, number][]): Measure[] => parts.map(([key, oz]) => ({ key, oz }));
const withDashes = (dashes: number, ...parts: [IngredientKey, number][]): Measure[] => [...s(...parts), { key: 'bitters', dashes }];

export const RECIPE_SPECS: Record<string, Measure[]> = {
  // Whiskey
  'old-fashioned': withDashes(2, ['whiskey', 2], ['sugar', 0.25]),
  manhattan: withDashes(2, ['whiskey', 2], ['sweetVermouth', 1]),
  'whiskey-sour': s(['whiskey', 2], ['lemon', 0.75], ['sugar', 0.75]),
  'whiskey-highball': s(['whiskey', 1.5], ['soda', 4]),
  boulevardier: s(['whiskey', 1.25], ['campari', 1], ['sweetVermouth', 1]),
  penicillin: s(['whiskey', 2], ['lemon', 0.75], ['honey', 0.375], ['gingerSyrup', 0.375]),
  'gold-rush': s(['whiskey', 2], ['honey', 0.75], ['lemon', 0.75]),
  'whiskey-ginger': s(['whiskey', 1.5], ['gingerAle', 4]),
  'rob-roy': withDashes(2, ['whiskey', 2], ['sweetVermouth', 1]),
  // Cognac
  sidecar: s(['cognac', 1.5], ['tripleSec', 0.75], ['lemon', 0.75]),
  'cognac-and-ginger': s(['cognac', 1.5], ['gingerBeer', 4], ['lime', 0.25]),
  'french-connection': s(['cognac', 1.5], ['amaretto', 0.75]),
  'cognac-sour': s(['cognac', 2], ['lemon', 0.75], ['sugar', 0.75]),
  // Tequila and mezcal
  margarita: s(['tequila', 2], ['tripleSec', 0.75], ['lime', 1]),
  paloma: s(['tequila', 2], ['lime', 0.5], ['grapefruitSoda', 4]),
  'tequila-sunrise': s(['tequila', 1.5], ['orangeJuice', 3], ['grenadine', 0.5]),
  'ranch-water': s(['tequila', 2], ['lime', 0.75], ['soda', 4]),
  'tommy-s-margarita': s(['tequila', 2], ['lime', 1], ['sugar', 0.5]),
  'tequila-mule': s(['tequila', 2], ['lime', 0.5], ['gingerBeer', 4]),
  'mezcal-negroni': s(['mezcal', 1], ['campari', 1], ['sweetVermouth', 1]),
  'mezcal-mule': s(['mezcal', 2], ['lime', 0.5], ['gingerBeer', 4]),
  // Vodka
  'moscow-mule': s(['vodka', 2], ['lime', 0.5], ['gingerBeer', 4]),
  cosmopolitan: s(['vodka', 1.5], ['tripleSec', 0.5], ['cranberry', 1], ['lime', 0.5]),
  'espresso-martini': s(['vodka', 2], ['coffeeLiqueur', 0.5], ['espresso', 1]),
  'vodka-martini': s(['vodka', 2.5], ['dryVermouth', 0.5]),
  screwdriver: s(['vodka', 1.5], ['orangeJuice', 4]),
  'cape-codder': s(['vodka', 1.5], ['cranberry', 4], ['lime', 0.25]),
  'sea-breeze': s(['vodka', 1.5], ['cranberry', 3], ['grapefruitJuice', 1]),
  'white-russian': s(['vodka', 2], ['coffeeLiqueur', 1], ['cream', 1]),
  'black-russian': s(['vodka', 2], ['coffeeLiqueur', 1]),
  'lemon-drop': s(['vodka', 2], ['tripleSec', 0.5], ['lemon', 1], ['sugar', 0.5]),
  'vodka-soda': s(['vodka', 1.5], ['soda', 4]),
  kamikaze: s(['vodka', 1], ['tripleSec', 1], ['lime', 1]),
  greyhound: s(['vodka', 1.5], ['grapefruitJuice', 4]),
  // Gin
  'gin-and-tonic': s(['gin', 2], ['tonic', 4]),
  negroni: s(['gin', 1], ['campari', 1], ['sweetVermouth', 1]),
  martini: s(['gin', 2.5], ['dryVermouth', 0.5]),
  gimlet: s(['gin', 2], ['lime', 0.75], ['sugar', 0.75]),
  'tom-collins': s(['gin', 2], ['lemon', 1], ['sugar', 0.5], ['soda', 2]),
  'french-75': s(['gin', 1], ['lemon', 0.5], ['sugar', 0.5], ['champagne', 3]),
  'bee-s-knees': s(['gin', 2], ['honey', 0.75], ['lemon', 0.75]),
  aviation: s(['gin', 2], ['maraschino', 0.5], ['lemon', 0.75]),
  southside: s(['gin', 2], ['lime', 1], ['sugar', 0.75]),
  'last-word': s(['gin', 0.75], ['chartreuse', 0.75], ['maraschino', 0.75], ['lime', 0.75]),
  // Rum
  mojito: s(['rum', 2], ['lime', 1], ['sugar', 0.75], ['soda', 2]),
  daiquiri: s(['rum', 2], ['lime', 1], ['sugar', 0.75]),
  'dark-n-stormy': s(['rum', 2], ['gingerBeer', 4], ['lime', 0.5]),
  'cuba-libre': s(['rum', 2], ['cola', 4], ['lime', 0.5]),
  'mai-tai': s(['rum', 2], ['tripleSec', 0.5], ['orgeat', 0.5], ['lime', 1]),
  painkiller: s(['rum', 2], ['pineapple', 4], ['orangeJuice', 1], ['coconutCream', 1]),
  'rum-punch': s(['rum', 1.5], ['pineapple', 2], ['orangeJuice', 2], ['lime', 0.5], ['grenadine', 0.25]),
  // Sparkling and wine
  mimosa: s(['champagne', 3], ['orangeJuice', 3]),
  'aperol-spritz': s(['prosecco', 3], ['aperol', 2], ['soda', 1]),
  'kir-royale': s(['champagne', 4.5], ['cassis', 0.5]),
  'hugo-spritz': s(['prosecco', 3], ['elderflower', 1], ['soda', 1]),
  sangria: s(['redWine', 4], ['orangeJuice', 1], ['cognac', 0.5], ['sugar', 0.25]),
  'red-wine-spritzer': s(['redWine', 4], ['soda', 2]),
  michelada: s(['beer', 12], ['lime', 0.5], ['tomato', 2]),
  // Liqueurs
  'amaretto-sour': s(['amaretto', 1.5], ['lemon', 1], ['sugar', 0.25]),
  'campari-soda': s(['campari', 1.5], ['soda', 4]),
  americano: s(['campari', 1], ['sweetVermouth', 1], ['soda', 3]),
  // No alcohol
  'virgin-mojito': s(['lime', 1], ['sugar', 0.75], ['soda', 5]),
  'shirley-temple': s(['gingerAle', 6], ['grenadine', 0.5]),
  'arnold-palmer': s(['icedTea', 4], ['lemonade', 4]),
  'ginger-lime-fizz': s(['gingerBeer', 6], ['lime', 0.75]),
  'cranberry-spritz': s(['cranberry', 3], ['soda', 3], ['lime', 0.25]),
  'pineapple-ginger-punch': s(['pineapple', 3], ['gingerAle', 3], ['lime', 0.5]),
  'cranberry-mule': s(['cranberry', 2], ['gingerBeer', 4], ['lime', 0.5]),
  'mint-lemonade': s(['lemonade', 6]),
  'apple-cider-spritz': s(['appleCider', 4], ['soda', 2]),
  'tonic-and-lime': s(['tonic', 6], ['lime', 0.5]),
  'roy-rogers': s(['cola', 6], ['grenadine', 0.5]),
  'orange-sunrise': s(['orangeJuice', 4], ['soda', 2], ['grenadine', 0.5]),
};
