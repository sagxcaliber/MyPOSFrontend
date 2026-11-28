/** Short lines shown under the Dashboard greeting. One is picked at random each time the Dashboard opens. */

export const MOTIVATION_QUOTES: string[] = [
  'Small steps every day add up to big results.',
  'Every great service starts with a smile.',
  'Consistency is the secret ingredient.',
  'Good food is made with patience and care.',
  'One happy customer at a time.',
  'Make today delicious.',
  'Great teams cook up great days.',
  'Do your best, and the rest will follow.',
  'Busy hands, happy guests.',
  'A clean kitchen and a kind word go a long way.',
];

export const FOOD_FACTS: string[] = [
  'Honey never spoils. Edible honey has been found in ancient Egyptian tombs.',
  'Botanically, bananas are berries, but strawberries are not.',
  'Peanuts are not nuts. They are legumes, like peas and lentils.',
  'Early cultivated carrots were purple and yellow. Orange carrots became popular in the 1600s.',
  'Apples float because about a quarter of their volume is air.',
  'Each cashew grows on the outside of a fruit called the cashew apple.',
  'India is the world’s largest producer of milk.',
  'India grows more spices than any other country.',
  'Tomatoes are fruits, botanically speaking.',
  'A pineapple plant takes about two years to produce a single fruit.',
  'Saffron is the most expensive spice by weight. It comes from the crocus flower.',
  'Cucumbers are about 95% water.',
  'Potatoes were the first vegetable grown in space, in 1995.',
  'Ripe cranberries bounce, which is one way farmers test them.',
  'Ketchup was sold as a medicine in the 1830s.',
  'Avocados only start to ripen after they are picked.',
  'Popcorn pops because the water inside each kernel turns to steam.',
  'White chocolate has no cocoa solids, only cocoa butter.',
  'The mango is the national fruit of India.',
  'Turmeric gets its bright yellow colour from a compound called curcumin.',
  'Black pepper was once so valuable it was called “black gold”.',
  'A strawberry carries around 200 seeds on its outside.',
  'Green bell peppers are unripe. Left on the plant, they turn yellow, orange or red.',
  'Coffee beans are the seeds of a fruit called the coffee cherry.',
  'After water, tea is the most widely consumed drink in the world.',
  'Rice is the staple food for more than half of the world’s people.',
  'Almonds are the seeds of a fruit closely related to the peach.',
  'Onions make you cry because cutting them releases a gas that irritates your eyes.',
];

export type DailyLine = { kind: 'quote' | 'fact'; text: string };

/** A random quote or food fact (food facts come up more often, as there are more of them). */
export function pickDailyLine(): DailyLine {
  const all: DailyLine[] = [
    ...MOTIVATION_QUOTES.map((text) => ({ kind: 'quote' as const, text })),
    ...FOOD_FACTS.map((text) => ({ kind: 'fact' as const, text })),
  ];
  return all[Math.floor(Math.random() * all.length)];
}
