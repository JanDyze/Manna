// An entry's own icon, from what it says: "Jollibee" gets fried chicken, "Gasoline" the fuel pump, a Shopee
// order whatever was bought. Rules are tried in order and the first one that matches wins, so the specific
// ones (what was bought) come before the general ones (where it was bought). Nothing matches: the
// category's icon, as before.

const RULES: [RegExp, string][] = [
  // fees on their own ("Wise transfer fee", "ATM withdrawal fee"), not a price that happens to include a fee
  [/\b(transfer|withdrawal|atm|bank|service|convenience|processing|late|annual)\s+(fees?|charges?)\b/i, 'percent'],

  // ---- things whose words look like food or drink: a rice cooker isn't rice, a Gasul refill isn't water
  [/rice cooker/i, 'ricecooker'],
  [/\blpg\b|gasul|solane|gas tank/i, 'lpg'],

  // ---- food & drink
  [/jollibee|chickenjoy|mcdo|mcdonald|\bkfc\b|mang inasal|fried chicken|\bchicken\b|popeyes|texas chicken|bonchon/i, 'chicken'],
  [/burger/i, 'burger'],
  [/pizza|greenwich|shakey|yellow cab/i, 'pizza'],
  [/red ribbon|goldilocks|\bcakes?\b|cupcake|conti'?s/i, 'cake'],
  // bread before coffee: "Spinach bread – Sip Coffee" is bread bought at a coffee shop
  [/bread|pandesal|bakery|bakeshop|ensaymada|donut|doughnut|\bbuns?\b/i, 'bread'],
  // coffee bought by the pack before coffee bought by the cup
  [/coffee pack|\b3 ?in ?1\b|nescafe|great taste|kopiko/i, 'coffeepack'],
  [/iced coffee|coftea|cold brew|frapp|macchiato|\biced (latte|americano|mocha|caramel|spanish|vanilla|white mocha)/i, 'icedcoffee'],
  [/milk ?tea|boba|chatime|macao imperial|gong cha|tiger sugar/i, 'milktea'],
  // after milk tea ("Tiger Sugar" is milk tea); formula before milk ("Nido milk" is formula)
  [/formula|bonna|\bnido\b|enfagrow/i, 'formula'],
  [/\bmilk\b|gatas|bear brand|alaska/i, 'milk'],
  [/sugar|asukal/i, 'sugar'],
  [/coffee|\bkape\b|starbucks|\bcafe\b|café|tim hortons|\blatte\b/i, 'hotcoffee'],
  [/ice ?cream|sorbetes|halo-?halo|dairy queen/i, 'icecream'],
  // after ice cream, so "ice cream" isn't a bag of ice
  [/\bice\b(?!\s*(tea|water))|\byelo\b/i, 'ice'],
  // silog meals are breakfast plates, before the tocino, longganisa and corned beef packs
  [/silog/i, 'egg'],
  // packs before the dishes they'd otherwise be: instant noodles, canned and frozen goods
  [/lucky me|instant noodles|pancit canton/i, 'noodlepack'],
  [/canned|sardines|corned|\bspam\b|\btuna\b/i, 'canned'],
  [/frozen|hotdog pack|tocino|longganisa/i, 'frozen'],
  [/noodle|ramen|pancit|\blomi\b|\bmami\b|\bmiki\b|chowking/i, 'noodles'],
  [/barbecue|\bbbq\b|inihaw|grill|sisig|lechon|liempo|hotdog/i, 'flame'],
  [/eggs? tray|tray of eggs/i, 'eggtray'],
  [/breakfast|silog|\beggs?\b|almusal/i, 'egg'],
  [/\bfish\b|seafood|tilapia|bangus|daing|sushi/i, 'fish'],
  [/\bpork\b|\bbeef\b|\bmeat\b|karne/i, 'meat'],
  // a sack of rice ("Rice 5kg", "Bigas") before a plate of it
  [/\brice\s*\d|sack of rice|bigas/i, 'ricesack'],
  [/\brice\b|kanin|lugaw|arroz/i, 'rice'],
  [/fruit|mango|banana|\bbuko\b/i, 'apple'],
  [/vegetables|gulay|veggies/i, 'veggies'],
  // cooking oil, not an oil change
  [/cooking oil|\boil\b(?! change)(?<!(engine|motor) oil)/i, 'oil'],
  [/ketchup|soy sauce|\btoyo\b|vinegar|\bsuka\b|condiments/i, 'condiments'],
  [/\bchips\b|piattos|\bnova\b|chippy|oishi/i, 'chips'],
  [/softdrink|soft drink|\bcoke\b|pepsi|\broyal\b|sprite|mountain dew/i, 'softdrink'],
  [/water jug|gallon|refill|mineral water|wilkins/i, 'waterjug'],
  [/pocari|gatorade|\bsoda\b|juice|\bwater\b(?! bill)|\bdrinks?\b/i, 'drink'],

  // ---- things bought
  [/\bshoes?\b|sneakers?|slippers?|sandals?|\bnike\b|adidas|pegasus/i, 'shoe'],
  [/t-?shirts?|\bshirts?\b|\bshorts\b|pants|jeans|\bdress\b|hoodie|jacket|clothes|\bsocks\b/i, 'shirt'],
  // before jewelry, so a swimming ring isn't a ring
  [/swimming|\bpool\b|beach|resort/i, 'beach'],
  [/earrings?|necklace|bracelet|\brings?\b|jewel/i, 'gem'],
  [/\bbible\b/i, 'bible'],
  [/costume|halloween|party/i, 'party'],
  // household and care goods before the general beauty and appliance rules
  // before shampoo, so an air conditioner isn't hair conditioner
  [/aircon|\bair ?con(ditioner)?\b|ac repair/i, 'aircon'],
  [/diapers?|pampers|eq dry/i, 'diaper'],
  [/pet food|dog food|cat food|pedigree|whiskas/i, 'petfood'],
  [/shampoo|(?<!air ?)conditioner/i, 'shampoo'],
  [/\bsoap\b|sabon|safeguard/i, 'soap'],
  [/toothpaste|colgate|close ?up/i, 'toothpaste'],
  [/tissue|toilet paper/i, 'tissue'],
  [/lotion|sunscreen/i, 'lotion'],
  [/towel/i, 'towel'],
  [/detergent|\bariel\b|\btide\b|\bsurf\b|downy/i, 'detergent'],
  [/cleaning spray|disinfectant|lysol/i, 'spray'],
  [/broom|walis|\bmops?\b/i, 'broom'],
  [/trash bag|garbage/i, 'trashbag'],
  [/\bpail\b|bucket|timba/i, 'bucket'],
  [/plumber|faucet|gripo/i, 'faucet'],
  [/battery|batteries/i, 'battery'],
  [/charger|power ?bank/i, 'charger'],
  [/sim card|\bsim\b/i, 'simcard'],
  [/notebook|school supplies|ballpen/i, 'notebook'],
  [/\bfan\b/i, 'fan'],
  [/refrigerator|\bref\b|fridge|washing machine|appliance/i, 'plug'],
  [/\bchairs?\b|\btable\b|\bbed\b|sofa|furniture|cabinet/i, 'sofa'],
  [/deodorant|body wash|skincare|perfume/i, 'beauty'],
  [/haircut|barber|salon/i, 'scissors'],
  // medicines by name before the pharmacy they came from
  [/vitamins?|ceelin|enervon/i, 'vitamins'],
  [/syrup|cough|biogesic|neozep/i, 'syrup'],
  [/first aid|bandage|band-?aid|betadine/i, 'firstaid'],
  [/glasses|optical/i, 'glasses'],
  [/medicine|\bmeds?\b|pharmacy|mercury drug|watsons|\bpills?\b/i, 'pill'],
  [/dentist|dental/i, 'tooth'],
  // after dental, so a dental clinic stays a tooth
  [/check-?up|doctor|consultation|clinic/i, 'doctor'],
  [/hospital|\blab\b/i, 'health'],
  [/\bgifts?\b|\bpresents?\b|pasalubong/i, 'gift'],
  [/pouch|drawstring|\bbelts?\b/i, 'bag'],

  // ---- getting around
  [/\bbeep\b|stored value card/i, 'beepcard'],
  [/tricycle|\btrike\b/i, 'tricycle'],
  [/parking/i, 'parking'],
  [/\btoll\b|\brfid\b|easytrip|autosweep/i, 'toll'],
  [/gasoline|\bgas\b|\bfuel\b|petron|\bshell\b|caltex|seaoil|diesel|unioil/i, 'fuel'],
  [/headlight|\bcar\b|\bgrab\b(?!\s*food)|taxi|angkas|joyride/i, 'car'],
  [/burgman|motor|helmet|scooter/i, 'motor'],
  [/jeep/i, 'jeep'],
  [/\bbus\b|victory liner|\bp2p\b/i, 'bus'],
  [/\blrt\b|\bmrt\b|\btrain\b|\bpnr\b/i, 'train'],
  [/ferry|\bboat\b|\broro\b|starlite|\b2go\b|montenegro/i, 'boat'],

  // ---- home & bills
  [/mobile load|\bload\b|\bglobe\b|\bsmart\b|\btnt\b|\bdito\b|\bgomo\b/i, 'phone'],
  [/wi-?fi|internet|pldt|converge|fiber/i, 'wifi'],
  [/meralco|electric|kuryente/i, 'bolt'],
  [/water bill|maynilad|manila water|\btubig\b/i, 'water'],
  [/netflix|youtube|disney|\bhbo\b|\bviu\b|iwantv|\btv\b/i, 'tv'],
  [/spotify|apple music|\bmusic\b/i, 'music'],
  [/cloud|google one|storage/i, 'cloud'],
  [/\brent\b|\bupa\b|landlord/i, 'key'],

  // ---- money moving and people
  [/padala|remittance|palawan express|palawan pawnshop|palawan pera padala|cebuana|\blbc\b/i, 'padala'],
  [/send money|\bsent to\b/i, 'send'],
  [/\batm\b|withdraw/i, 'atm'],
  // before sponsorship, so the church's AC sponsorship isn't a child's
  [/church/i, 'church'],
  [/sponsorship|\bchild\b/i, 'baby'],
  [/mother|\bmama\b|\bnanay\b|\bmom\b|father|\bpapa\b|tatay|family/i, 'family'],
  [/\bhome\b|\bhouse\b/i, 'home'],
  [/shopee|lazada|tiktok shop|zalora|\border\b|parcel|delivery/i, 'box'],
  [/groceries|grocery|supermarket|hypermarket|\bmart\b|citimart|puregold|savemore|7-?eleven|alfamart|ministop/i, 'cart'],
  [/salary|payroll|sweldo/i, 'cash'],
]

/** The icon an entry's words point to, or null to use its category's. */
export function iconFromNote(note: string | null | undefined): string | null {
  if (!note) return null
  for (const [re, icon] of RULES) if (re.test(note)) return icon
  return null
}
