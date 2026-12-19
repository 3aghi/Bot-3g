/**
 * Shared level curve copied from core.py's LEVEL_XP canonical progression.
 * Keep this module dependency-free so missions and progression can both import it.
 */
export const LEVEL_XP = (() => {
  const a=[0,5,12];
  for(let level=4;level<=100;level++)a[level-1]=a[level-2]+Math.round(5+(level-3)**1.55);
  return Object.freeze(a);
})();
