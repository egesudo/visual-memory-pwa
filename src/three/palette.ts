// Three candidate looks for the same 3D lake. The user picks one in the scene lab.
export type StyleId = 'hybrid' | 'ukiyoe' | 'clay' | 'sumi';
export type Role =
  | 'hull' | 'wood' | 'kimono' | 'skin' | 'straw' | 'vermilion' | 'ink' | 'stone' | 'pine' | 'trunk' | 'grass'
  | 'pad' | 'lotus' | 'basket' | 'koiWhite' | 'koiRed' | 'floatWhite'
  | 'places' | 'events' | 'lessons' | 'activities' | 'career' | 'shopping';

export interface Style {
  name: string;
  sky: [top: string, mid: string, horizon: string];
  sun: string; fog: string; fogNear: number; fogFar: number;
  mountains: [far: string, mid: string, near: string];
  water: { deep: string; shallow: string; line: string; pattern: 0 | 1 | 2; opacity: number };
  shading: 'toon' | 'standard'; steps: number; outline: number; shadows: boolean;
  light: number; ambient: number; paper: number; cameraY: number;
  hemi?: [sky: string, ground: string]; // soft fill light colors
  colors: Record<Role, string>;
}

export const STYLES: Record<StyleId, Style> = {
  // Chosen look: ukiyo-e palette, outlines and seigaiha water, lit with the clay diorama's soft light and shadows.
  hybrid: {
    name: 'Ukiyo-e + yumuşak ışık',
    sky: ['#36557A', '#C4D2CF', '#F3E6CB'], sun: '#E58A5C', fog: '#E8DFCB', fogNear: 15, fogFar: 62,
    mountains: ['#ADBBBA', '#7E929B', '#4A6274'],
    water: { deep: '#1F4068', shallow: '#5A879D', line: '#F2EBDA', pattern: 1, opacity: 0.86 },
    shading: 'standard', steps: 0, outline: 0.016, shadows: true, light: 2.5, ambient: 1.55, paper: 0.26, cameraY: 2.4,
    hemi: ['#FFF3DE', '#6F8790'],
    colors: {
      hull: '#6B4630', wood: '#A87D4E', kimono: '#284A78', skin: '#EBCBA6', straw: '#D6AE66', vermilion: '#CC4430',
      ink: '#22252B', stone: '#9A9C94', pine: '#365A45', trunk: '#54412F', grass: '#7A8A52', pad: '#5F8042', lotus: '#EFB7BF',
      basket: '#C9A066', koiWhite: '#F7F2E8', koiRed: '#E0592F', floatWhite: '#F7F2E8',
      places: '#1F4068', events: '#CC4430', lessons: '#2A2D33', activities: '#6F7F47', career: '#6A4C8C', shopping: '#2E7A74',
    },
  },
  ukiyoe: {
    name: 'Toon ukiyo-e',
    sky: ['#29466B', '#B9C9C8', '#F0E3C8'], sun: '#E07A4F', fog: '#E6DCC6', fogNear: 14, fogFar: 60,
    mountains: ['#A9B7B6', '#7A8F98', '#425B6E'],
    water: { deep: '#1D3A63', shallow: '#4E7C95', line: '#F2EBDA', pattern: 1, opacity: 0.84 },
    shading: 'toon', steps: 3, outline: 0.022, shadows: false, light: 2.2, ambient: 1.3, paper: 0.32, cameraY: 2.4,
    colors: {
      hull: '#5A3B28', wood: '#9A7448', kimono: '#22406B', skin: '#E7C7A2', straw: '#CDA45E', vermilion: '#C63A28',
      ink: '#1E2026', stone: '#8E9189', pine: '#2F4B3B', trunk: '#4A3A2E', grass: '#6E7D4A', pad: '#55743A', lotus: '#EBB2B9',
      basket: '#BE955C', koiWhite: '#F5F0E6', koiRed: '#DA5230', floatWhite: '#F5F0E6',
      places: '#1D3A63', events: '#C63A28', lessons: '#24262B', activities: '#6B7A45', career: '#64468A', shopping: '#2A736D',
    },
  },
  clay: {
    name: 'Kil diorama',
    sky: ['#9CC6DD', '#DCEAF0', '#FBE6D4'], sun: '#FFD9A6', fog: '#E4EDF0', fogNear: 18, fogFar: 70,
    mountains: ['#C9D7DC', '#AFC3C9', '#93AEB5'],
    water: { deep: '#4F8FA6', shallow: '#93C8D4', line: '#FFFFFF', pattern: 0, opacity: 0.9 },
    shading: 'standard', steps: 0, outline: 0, shadows: true, light: 2.6, ambient: 1.6, paper: 0.08, cameraY: 3.3,
    colors: {
      hull: '#A86E4B', wood: '#CFA172', kimono: '#4E77B0', skin: '#F2CDA8', straw: '#E8C47B', vermilion: '#E2553F',
      ink: '#4A3C33', stone: '#BDBAB0', pine: '#4F8A5B', trunk: '#7A5A44', grass: '#8DB26A', pad: '#7FAE5A', lotus: '#F7B9C6',
      basket: '#DDB274', koiWhite: '#FFF9F0', koiRed: '#F26C3B', floatWhite: '#FFFFFF',
      places: '#3F6FB0', events: '#E2553F', lessons: '#4A4E57', activities: '#7F9A4E', career: '#8C6BB8', shopping: '#3E9A92',
    },
  },
  sumi: {
    name: 'Sumi-e mürekkep',
    sky: ['#DCD8CF', '#ECE9E1', '#F2EFE8'], sun: '#B8322A', fog: '#ECE9E1', fogNear: 8, fogFar: 42,
    mountains: ['#D3CFC6', '#ADA9A0', '#77746E'],
    water: { deep: '#8B8F92', shallow: '#D3D0C8', line: '#2A2A2A', pattern: 2, opacity: 0.86 },
    shading: 'toon', steps: 2, outline: 0.032, shadows: false, light: 2.0, ambient: 1.6, paper: 0.5, cameraY: 2.4,
    colors: {
      hull: '#383838', wood: '#5B5853', kimono: '#2B2F36', skin: '#D9D3C7', straw: '#A8A194', vermilion: '#B8322A',
      ink: '#1A1A1A', stone: '#8A8780', pine: '#4A4A47', trunk: '#2F2E2C', grass: '#77766E', pad: '#6E6E66', lotus: '#D6C7C2',
      basket: '#9A9489', koiWhite: '#F1EEE6', koiRed: '#B8322A', floatWhite: '#F1EEE6',
      places: '#3E4A5C', events: '#B8322A', lessons: '#2A2A2A', activities: '#5E6650', career: '#55505E', shopping: '#4A5856',
    },
  },
};
