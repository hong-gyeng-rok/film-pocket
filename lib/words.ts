const RAW = `
about above abuse actor adapt admit adopt adult after again agent agree ahead alarm album alert alike alive allow alone along alter amber among angel anger angle angry apart apple apply arena argue arise armor aroma array arrow aside asset attic audio audit avoid award aware awful bacon badge baker bases basic basin basis beach beard began begin being below bench berry birth black blade blame bland blank blast blaze bleed blend bless blind blink bliss block blood bloom blouse board boast bonus boost booth bound brain brand brass brave bread break breed brick bride brief bring broad brook brown brush build built bunch burst buyer cabin cable camel candy cargo carry carve catch cause chain chair chalk charm chart chase cheap cheat check cheek cheer chest chief child chili chill china choir chord chunk cigar civic civil claim class clean clear clerk click cliff climb cling clock close cloth cloud clown coast cocoa color comet comic coral couch could count court cover craft crash crate crawl crazy cream creek crest crime crisp cross crowd crown crude cruel crumb crush crust curve cycle daily dairy dance death debug debut delay depth derby devil diary digit dirty ditch dodge donor doubt dough draft drain drama drank drawn dream dress dried drift drill drink drive droit drove drunk dryer dummy dusty dying eager early earth eight elbow elder elect elite ember empty enemy enjoy enter entry equal error essay event every exact exist extra faint faith false fancy fatal fault favor feast fence ferry fever fiber field fifth fifty fight final first fixed flame flank flash flask fleet flesh flick flint float flock flood floor flour fluid flush flute focus force forge forth found frame frank fraud fresh front frost fruit fully funny ghost given glass glide globe glory glove going grace grade grain grand grant grape graph grasp grass grave gravy great green greet grief grill grind groan group grown guard guess guest guide guild guilt habit happy hardy haste hasty haunt heart heavy hedge hello hence heron hilly hinge hitch hobby honey honor horse hotel house human humor hurry ideal image imply index inner input irony issue ivory jelly jewel joint joker jolly judge juice juicy knife knock known label labor lance large laser later laugh layer learn lease least leave legal lemon level light limit linen lined liner liver lobby local lodge logic loose lover lower loyal lucky lunar lunch lying lyric magic major maker mango manor maple march match maybe mayor medal media melon mercy merit merry metal meter midst might minor minus mixed model money month moral motor mount mouse mouth movie music nasty naval needs never newer newly night noble noise north notch noted novel nurse occur ocean offer often olive onion onset opera orbit order other otter outer owned owner paint panel panic paper party paste patch pause peace peach pearl pedal penalty is wrong
`.replace(/\s+/g, " ").trim();

const EXTRA = `
piano piece pilot pitch pixel place plain plane plant plate plead pluck point polar porch pound power press price pride prime print prior prize proof proud prove pulse punch queen query quick quiet quilt quote radio raise rally ranch range rapid ratio reach react ready realm rebel refer reign relax relay reply rider ridge right rigid rinse rival river roast robot rocky roman rough round royal rugby ruler rural sadly salad salty sandy scale scare scene scent scoop scope score scout scrap screw serve setup shade shady shake shall shame shape share shark sharp sheep sheer sheet shelf shell shift shine shirt shock shoot shore short shout sight silly since sixth skill skirt skull slate sleep slice slide slope small smart smell smile smoke snack snake sneak sober solar solid solve sorry sound south space spare spark speak speed spell spend spice spicy spike spill spine spite split spoil spoke spoon sport spot spray squad stack staff stage stain stair stake stall stamp stand stare start state steak steal steam steel steep steer stick still stock stone stood stool store storm story stove strap straw strip stuck study stuff style sugar suite sunny super surge swamp swear sweat sweet swell swift swing sword table taste teach tease teeth tempo thank their theme there thick thief thigh thing think third those three threw throw thumb tiger tight timer tired title toast today token tooth topic torch total touch tough towel tower toxic trace track trade trail train trait trash treat trend trial tribe trick tried troop truck truly trunk trust truth tulip tumor twist ultra uncle under union unite until upper upset urban urge using usual vague valid value video virus visit vital vivid voice voter wagon waste watch water wave weary weave weird whale wheat wheel where which while white whole whose width witch woman world worry worth would wound wreck write wrong wrote yacht yearn young youth zebra
`;

function collect(source: string) {
  return source
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((word) => word.length === 5);
}

export const WORDS = [...new Set([...collect(RAW), ...collect(EXTRA)])].sort();
export const WORD_SET = new Set(WORDS);

export function scoreGuess(guess: string, answer: string) {
  const result: ("good" | "near" | "miss")[] = ["miss", "miss", "miss", "miss", "miss"];
  const pool = answer.split("");
  for (let i = 0; i < 5; i += 1) {
    if (guess[i] === answer[i]) {
      result[i] = "good";
      pool[i] = "";
    }
  }
  for (let i = 0; i < 5; i += 1) {
    if (result[i] === "good") continue;
    const at = pool.indexOf(guess[i]);
    if (at >= 0) {
      result[i] = "near";
      pool[at] = "";
    }
  }
  return result;
}
