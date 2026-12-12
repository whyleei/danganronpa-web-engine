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
export const NATIVE_BOSS12_MODELS=[90,95,321,...NATIVE_BOSS12_PARTS.map(([model])=>model),...NATIVE_BOSS_MINE_MODELS] as const;
export const NATIVE_BOSS12_MOTIONS=NATIVE_BOSS12_PARTS.map(([,motion])=>motion);
/** Command 55 / program 190 and 016FA0 / 02FE60. */
export const NATIVE_BOSS12_EFFECTS=[106,139,NATIVE_BOSS_MINE_EFFECT] as const;
export const NATIVE_BOSS12_CUES=[526,527,529,1041,...NATIVE_BOSS_MINE_CUES] as const;
