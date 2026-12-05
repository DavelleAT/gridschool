// Technique IDs, skill flags, solver ranking and teaching order.
const S={SCAN:0,NOTES:1,NAKED_SINGLE:2,HIDDEN_SINGLE:3,ELIM:4,NAKED_SUBSET:5,HIDDEN_SUBSET:6,POINTING:7,BOXLINE:8,XWING:9,SWORDFISH:10,XYWING:11,TOGETHER:12,STRONG:13,SKYSCRAPER:14,KITE:15,COLORING:16,XYZWING:17,CORNER:18,CENTER:19,WWING:20,ER:21};
const SPOT_ONE_DIGIT=new Set([S.HIDDEN_SINGLE,S.POINTING,S.BOXLINE,S.XWING,S.SWORDFISH,S.SKYSCRAPER,S.KITE,S.COLORING,S.ER]);
const LONG_WALKTHROUGHS=new Set([S.XWING,S.SWORDFISH,S.XYWING,S.SKYSCRAPER,S.KITE,S.COLORING,S.XYZWING,S.WWING,S.ER]);
const YES_NO_SKILLS=new Set([S.NOTES,S.ELIM,S.TOGETHER,S.STRONG]);
const FIND_IN_ONE_AREA=new Set([S.SCAN,S.STRONG,S.CORNER,S.CENTER]);
const SINGLE_SQUARE_ANSWERS=new Set([S.SCAN,S.NAKED_SINGLE,S.HIDDEN_SINGLE]);
const SUBSET_SKILLS=new Set([S.NAKED_SUBSET,S.HIDDEN_SUBSET]);
const FISH_SKILLS=new Set([S.XWING,S.SWORDFISH]);
const ERASE_ZONE_SKILLS=new Set([S.NAKED_SUBSET,S.HIDDEN_SUBSET,S.POINTING,S.BOXLINE,S.XWING,S.SWORDFISH,S.XYWING,S.SKYSCRAPER,S.KITE,S.COLORING,S.XYZWING,S.WWING,S.ER]);
const ONE_DIGIT_IDLE_SHAPES=new Set([S.POINTING,S.BOXLINE,S.XWING,S.SWORDFISH,S.SKYSCRAPER,S.KITE,S.COLORING,S.ER]);
const AREA_SINGLES=new Set([S.SCAN,S.HIDDEN_SINGLE]);
const FOUR_SPOT_TAPS=new Set([S.XWING,S.SKYSCRAPER,S.KITE,S.WWING]);

// Difficulty rank of each technique id; used to decide which tools a position may assume.
const techRank={[S.SCAN]:1,[S.NAKED_SINGLE]:1,[S.HIDDEN_SINGLE]:1,[S.POINTING]:2,[S.BOXLINE]:2,[S.NAKED_SUBSET]:3,[S.HIDDEN_SUBSET]:4,[S.XWING]:5,[S.SKYSCRAPER]:5.5,[S.KITE]:5.6,[S.ER]:5.7,[S.COLORING]:5.8,[S.SWORDFISH]:6,[S.XYWING]:7,[S.WWING]:7.2,[S.XYZWING]:7.5};
const toolsUpTo=t=>logicOrder.filter(x=>techRank[x]<=techRank[t]);
// Skill map sections, easiest first. Lesson ids index T.
const GROUPS=[['Basics','Fill the easy squares',[S.SCAN,S.CORNER,S.CENTER,S.NOTES,S.NAKED_SINGLE,S.HIDDEN_SINGLE,S.ELIM]],['Intermediate','Patterns in the notes',[S.NAKED_SUBSET,S.HIDDEN_SUBSET,S.POINTING,S.BOXLINE]],['Advanced','Patterns across the board',[S.STRONG,S.XWING,S.SKYSCRAPER,S.KITE,S.ER,S.COLORING,S.SWORDFISH,S.XYWING,S.XYZWING,S.WWING]],['Final step','Everything on one board',[S.TOGETHER]]];
// The order lessons are taken in, as shown on the skill map. Next skill and Continue follow it.
const ORDER=GROUPS.flatMap(g=>g[2]);
// Skills an Apply puzzle may use: the solving techniques taught at or before t on the skill map.
const applyTools=t=>logicOrder.filter(x=>ORDER.indexOf(x)<=ORDER.indexOf(t));
