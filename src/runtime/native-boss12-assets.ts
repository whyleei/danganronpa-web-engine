/** 014790 / 20D7B0: additional models, characters and part motion files. */
export const NATIVE_BOSS12_TYPE=76;
export const NATIVE_BOSS12_CHILDREN=[197,150] as const;
export const NATIVE_BOSS_MINE_MODELS=[117,312] as const;
export const NATIVE_BOSS_MINE_EFFECT=151;
export const NATIVE_BOSS_MINE_CUES=[1042,1043] as const;
export const NATIVE_BOSS12_PARTS=[
 [106,79,10],[107,80,31],[108,81,53],[109,82,76],[110,83,105],[111,84,106],
 [112,85,107],[113,86,127],[114,87,133],[115,88,139],[116,89,145],
] as const;
export const NATIVE_BOSS12_MODELS=[83,90,95,262,263,269,321,...NATIVE_BOSS12_PARTS.map(([model])=>model),...NATIVE_BOSS_MINE_MODELS] as const;
export const NATIVE_BOSS12_MOTIONS=[56,...NATIVE_BOSS12_PARTS.map(([,motion])=>motion)] as const;
/** 017270 missiles, program 190 and 016FA0/02FE60 mines. */
export const NATIVE_BOSS12_EFFECTS=[29,39,43,58,71,72,106,139,144,145,150,NATIVE_BOSS_MINE_EFFECT] as const;
export const NATIVE_BOSS12_CUES=[512,513,514,519,520,521,522,526,527,529,532,533,534,535,536,1041,...NATIVE_BOSS_MINE_CUES] as const;
export const NATIVE_BOSS12_MISSILE_DROPS=[1,0,0,0,0,0,0,0,0,0] as const;
