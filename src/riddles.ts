// Mystery words: one hides in every puzzle, off the list, with a riddle for a clue. Written for this game.
export interface Riddle { word: string; pic: string; clue: string }
const r = (word: string, pic: string, clue: string): Riddle => ({ word, pic, clue });
export const RIDDLES: Record<string, Riddle[]> = {
  animals: [r('SLOTH', '🦥', 'I live upside down and never hurry.'), r('KANGAROO', '🦘', 'I carry my baby in a built-in pocket.'), r('SKUNK', '🦨', "Scare me and you'll smell it for days."),
    r('HEDGEHOG', '🦔', 'I roll up into a ball of needles.'), r('SNAKE', '🐍', 'No legs, and I smell with my tongue.'), r('ELEPHANT', '🐘', 'I can take a shower with my own nose.')],
  space: [r('SUN', '☀️', 'The only star you see in the daytime.'), r('EARTH', '🌍', 'The only planet where anyone has eaten pizza.'), r('ROBOT', '🤖', 'I explore Mars and never need a snack.'),
    r('MOON', '🌙', "I'm full once a month and never eat."), r('RINGS', '🪐', 'Saturn wears these, but not on its fingers.'), r('COMET', '☄️', 'A dirty snowball with a very long tail.')],
  food: [r('EGG', '🥚', 'You have to break me before you can use me.'), r('ONION', '🧅', "Cut me and you're the one who cries."), r('CORN', '🌽', "I have ears but can't hear."),
    r('BANANA', '🍌', 'I wear a yellow coat and get spots when I get old.'), r('ICECREAM', '🍦', 'Eat me fast or wear me. (Two words, no gap.)'), r('TOAST', '🍞', 'Bread goes down, I pop up.')],
  ocean: [r('TREASURE', '💎', 'X marks my spot.'), r('SAILBOAT', '⛵', 'I run on wind and never need fuel.'), r('DIVER', '🤿', "I wear flippers but I'm not a seal."),
    r('ICEBERG', '🧊', 'Most of me hides under the water.'), r('SALT', '🧂', "You can't see me in the sea, but you can taste me."), r('ISLAND', '🏝️', "I'm land with water on every side.")],
  sports: [r('BOWLING', '🎳', 'The sport where a strike is good news.'), r('ARROW', '🏹', 'I fly point first at the target.'), r('TROPHY', '🏆', "I'm a cup nobody drinks from."),
    r('SURFER', '🏄', 'I stand on a board and wait for a wave.'), r('HOOP', '🏀', 'Balls drop through me and everyone cheers.'), r('SLED', '🛷', "I'm only fun going downhill.")],
  weather: [r('SNOWMAN', '⛄', 'I have a carrot nose and I hate warm days.'), r('UMBRELLA', '☂️', 'I go up when the rain comes down.'), r('PUDDLE', '💧', 'Rain leaves me behind for you to jump in.'),
    r('SUNSHINE', '🌞', "Without me you'd have no shadow."), r('WIND', '🌬️', 'I can slam a door, but I have no hands.'), r('ICE', '⛸️', "I'm water you can walk on.")],
  music: [r('BELL', '🔔', 'I have a tongue but can only say one thing.'), r('RADIO', '📻', 'I sing and talk all day but have no mouth.'), r('DRUM', '🥁', 'The more you hit me, the happier the band.'),
    r('KEYS', '🎹', "A piano has 88 of these and can't open a door."), r('ENCORE', '👏', 'Clap loudly enough and the band plays one of these.'), r('DANCE', '💃', 'What your feet do when they like a song.')],
  school: [r('GLOBE', '🌐', "I'm the whole world, and I fit on a desk."), r('SCISSORS', '✂️', 'Two blades and two holes for your fingers.'), r('CALENDAR', '📅', "I'm full of dates you can't eat."),
    r('CLOCK', '⏰', 'I have hands and a face, but no body.'), r('BOOK', '📖', 'I have a spine but no bones.'), r('APPLE', '🍎', 'The classic present for a teacher.')],
  nature: [r('BEE', '🐝', 'I turn flowers into honey.'), r('CACTUS', '🌵', "I'm green, I'm thirsty, and you should not hug me."), r('TREE', '🌳', 'I have a trunk, but I never pack it.'),
    r('MUSHROOM', '🍄', 'I look like a tiny umbrella on the forest floor.'), r('FLOWER', '🌸', 'Bees visit me, and I never visit them.'), r('LEAF', '🍂', "I fall every autumn and never get hurt.")],
  games: [r('JOKER', '🃏', "The card that's always laughing."), r('DART', '🎯', 'Throw me at the middle.'), r('JIGSAW', '🧩', "I arrive in pieces, and that's fine."),
    r('TEDDY', '🧸', "I'm a bear who is never hungry."), r('CONSOLE', '🎮', 'Plug me in and pass the controller.'), r('BALLOON', '🎈', 'The more air you give me, the bigger I get.')],
  body: [r('EYES', '👀', 'We can see everything except ourselves.'), r('FOOT', '🦶', "I'm twelve inches long, or I'm in your shoe."), r('MOUTH', '👄', 'The toothbrush goes in here.'),
    r('HAIR', '💇', "Cut me and it doesn't hurt at all."), r('SMILE', '😁', 'Give one away and you usually get one back.'), r('HAND', '✋', "I have a palm, but I'm not a beach.")],
  travel: [r('BICYCLE', '🚲', "Two wheels, and you're the engine."), r('ANCHOR', '⚓', "Drop me and the ship stays put."), r('LUGGAGE', '🧳', "Packed neatly before the trip, a mess after it."),
    r('WINDOW', '🪟', 'The best seat on the plane is next to me.'), r('TUNNEL', '🚇', 'Trains go in one end of me and out the other.'), r('PILOT', '🧑‍✈️', 'My office has the best view in the world.')],
};
export const RIDDLE_TOTAL = Object.values(RIDDLES).reduce((n, l) => n + l.length, 0);
/** The next riddle for a theme: one not solved yet if there is one. */
export function pickRiddle(theme: string, solved: Set<string>, r: () => number): Riddle {
  const all = RIDDLES[theme], left = all.filter(x => !solved.has(x.word)), pool = left.length ? left : all;
  return pool[Math.floor(r() * pool.length)];
}
