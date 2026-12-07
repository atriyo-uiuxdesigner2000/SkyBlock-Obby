import type { CharacterSkinSpec, JumpTrailSpec } from './types';

export const CHARACTER_SKINS: CharacterSkinSpec[] = [
  {
    id: 'cobalt-runner',
    name: 'Cobalt Runner',
    cost: 0,
    jacketColor: 0x2563eb,
    accentColor: 0xf97316,
    capColor: 0xef4444,
    pantsColor: 0x1e293b,
    shoeColor: 0xf8fafc,
    visorColor: 0x0f172a,
    swatchHex: ['#2563EB', '#F97316', '#EF4444'],
  },
  {
    id: 'mint-dash',
    name: 'Mint Dash',
    cost: 15,
    jacketColor: 0x10b981,
    accentColor: 0xa3e635,
    capColor: 0x0f172a,
    pantsColor: 0x334155,
    shoeColor: 0x6ee7b7,
    visorColor: 0x052e16,
    swatchHex: ['#10B981', '#A3E635', '#0F172A'],
  },
  {
    id: 'bubblegum-pop',
    name: 'Bubblegum Pop',
    cost: 25,
    jacketColor: 0xec4899,
    accentColor: 0xfde047,
    capColor: 0x38bdf8,
    pantsColor: 0x6d28d9,
    shoeColor: 0xf8fafc,
    visorColor: 0x3b0764,
    swatchHex: ['#EC4899', '#FDE047', '#38BDF8'],
  },
  {
    id: 'cyber-volt',
    name: 'Cyber Volt',
    cost: 35,
    jacketColor: 0x0f172a,
    accentColor: 0x06b6d4,
    capColor: 0xec4899,
    pantsColor: 0x020617,
    shoeColor: 0x22d3ee,
    visorColor: 0x67e8f9,
    swatchHex: ['#0F172A', '#06B6D4', '#EC4899'],
  },
  {
    id: 'golden-champ',
    name: 'Golden Champ',
    cost: 50,
    jacketColor: 0xfacc15,
    accentColor: 0xf97316,
    capColor: 0xfef08a,
    pantsColor: 0x1e293b,
    shoeColor: 0xfde047,
    visorColor: 0x451a03,
    swatchHex: ['#FACC15', '#F97316', '#FEF08A'],
  },
];

export const JUMP_TRAILS: JumpTrailSpec[] = [
  {
    id: 'none',
    name: 'Classic Air',
    cost: 0,
    primaryColor: 0xffffff,
    secondaryColor: 0xffffff,
    swatchHex: ['#64748B', '#94A3B8'],
  },
  {
    id: 'sky-spark',
    name: 'Sky Sparks',
    cost: 12,
    primaryColor: 0x38bdf8,
    secondaryColor: 0xe0f2fe,
    swatchHex: ['#38BDF8', '#E0F2FE'],
  },
  {
    id: 'sugar-fizz',
    name: 'Sugar Fizz',
    cost: 20,
    primaryColor: 0xf472b6,
    secondaryColor: 0xfde047,
    swatchHex: ['#F472B6', '#FDE047'],
  },
  {
    id: 'emerald-pulse',
    name: 'Emerald Pulse',
    cost: 25,
    primaryColor: 0x22c55e,
    secondaryColor: 0xa3e635,
    swatchHex: ['#22C55E', '#A3E635'],
  },
  {
    id: 'cyber-prism',
    name: 'Cyber Prism',
    cost: 35,
    primaryColor: 0x06b6d4,
    secondaryColor: 0xec4899,
    swatchHex: ['#06B6D4', '#EC4899'],
  },
];

export function getSkinById(id: string): CharacterSkinSpec {
  return CHARACTER_SKINS.find((s) => s.id === id) ?? CHARACTER_SKINS[0];
}

export function getTrailById(id: string): JumpTrailSpec {
  return JUMP_TRAILS.find((t) => t.id === id) ?? JUMP_TRAILS[0];
}
