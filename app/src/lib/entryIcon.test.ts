import { describe, expect, it } from 'vitest'
import { iconFromNote } from './entryIcon'
import { MORE_MARKUP } from '../components/icons-more'
import { ICON_MARKUP } from '../components/icons'
import { GLYPHS } from '../components/Glyph'

const cases: [string, string][] = [
  // groceries and items
  ['Rice 5kg', 'ricesack'],
  ['Bigas', 'ricesack'],
  ['Sack of rice', 'ricesack'],
  ['Bear Brand', 'milk'],
  ['Sardines', 'canned'],
  ['Cooking oil', 'oil'],
  ['Asukal', 'sugar'],
  ['Nescafe 3in1', 'coffeepack'],
  ['Lucky Me', 'noodlepack'],
  ['Piattos', 'chips'],
  ['Coke 1.5L', 'softdrink'],
  ['Wilkins gallon', 'waterjug'],
  ['Yelo', 'ice'],
  ['Toyo at suka', 'condiments'],
  ['Gulay', 'veggies'],
  ['Pork kasim', 'meat'],
  ['Tocino', 'frozen'],
  ['Tray of eggs', 'eggtray'],
  ['Nido', 'formula'],
  ['Pampers', 'diaper'],
  ['Pedigree dog food', 'petfood'],
  // care
  ['Shampoo', 'shampoo'],
  ['Safeguard soap', 'soap'],
  ['Colgate', 'toothpaste'],
  ['Toilet paper', 'tissue'],
  ['Sunscreen', 'lotion'],
  ['Bath towel', 'towel'],
  // home
  ['Ariel detergent', 'detergent'],
  ['Lysol', 'spray'],
  ['Walis tambo', 'broom'],
  ['Garbage bags', 'trashbag'],
  ['Timba', 'bucket'],
  ['Plumber', 'faucet'],
  ['Aircon cleaning', 'aircon'],
  ['Gasul refill', 'lpg'],
  ['Rice cooker', 'ricecooker'],
  ['AA batteries', 'battery'],
  ['Power bank', 'charger'],
  ['Globe sim card', 'simcard'],
  // health, school
  ['Enervon', 'vitamins'],
  ['Biogesic', 'syrup'],
  ['Band-aid', 'firstaid'],
  ['Eyeglasses', 'glasses'],
  ['Check-up', 'doctor'],
  ['School supplies', 'notebook'],
  // getting around, money
  ['Beep card load', 'beepcard'],
  ['Tricycle', 'tricycle'],
  ['Parking SM', 'parking'],
  ['Easytrip load', 'toll'],
  ['Palawan padala', 'padala'],
  ['ATM', 'atm'],
  ['Palawan Express', 'padala'],
  ['Air conditioner cleaning', 'aircon'],
  ['Shampoo and conditioner', 'shampoo'],
  // silog plates stay breakfast, not the packs their names start with
  ['Tocino silog', 'egg'],
  ['Longsilog', 'egg'],
  ['Longganisa silog', 'egg'],
  ['Corned beef silog', 'egg'],
  ['Tapsilog', 'egg'],
  ['Ice water', 'drink'],
]

// what these mapped to before the new icons, and still must
const unchanged: [string, string][] = [
  ['Jollibee', 'chicken'],
  ['Starbucks latte', 'hotcoffee'],
  ['Grab to the office', 'car'],
  ['Fried rice', 'rice'],
  ['Milk tea', 'milktea'],
  ['Tiger Sugar', 'milktea'],
  ['Ice cream', 'icecream'],
  ['Iced coffee', 'icedcoffee'],
  ['Pancit', 'noodles'],
  ['Pork BBQ', 'flame'],
  ['Hotdog', 'flame'],
  ['Silog', 'egg'],
  ['Tilapia', 'fish'],
  ['Water bill', 'water'],
  ['Pocari', 'drink'],
  ['Dental clinic', 'tooth'],
  ['Hospital', 'health'],
  ['Mercury Drug', 'pill'],
  ['Perfume', 'beauty'],
  ['Smart load', 'phone'],
  ['Send money to Mama', 'send'],
  ['ATM withdrawal fee', 'percent'],
  ['Gasoline', 'fuel'],
  ['Seaoil', 'fuel'],
]

describe('iconFromNote', () => {
  it.each(cases)('%s -> %s', (note, icon) => expect(iconFromNote(note)).toBe(icon))
  it.each(unchanged)('still: %s -> %s', (note, icon) => expect(iconFromNote(note)).toBe(icon))
  it('keeps common words from catching the wrong thing', () => {
    expect(iconFromNote('Novaliches')).toBeNull()
    expect(iconFromNote('Yuletide')).toBeNull()
    expect(iconFromNote('Toyota service')).toBeNull()
    expect(iconFromNote('Price 50')).toBeNull()
    expect(iconFromNote('Oil change')).not.toBe('oil')
    expect(iconFromNote('Palawan trip')).not.toBe('padala')
    expect(iconFromNote('Ice tea')).not.toBe('ice')
    expect(iconFromNote('Iced tea')).not.toBe('ice')
  })
  it('only points to icons that exist', () => {
    for (const [, icon] of [...cases, ...unchanged]) expect(Boolean(ICON_MARKUP[icon] ?? MORE_MARKUP[icon]) || GLYPHS.includes(icon)).toBe(true)
  })
})
