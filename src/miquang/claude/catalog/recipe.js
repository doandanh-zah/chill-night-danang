// Recipe data. CLAUDE_RECIPE is the exact shape S08 createRitual accepts. Durations
// are game balance, not cooking guidance. RECIPE_DETAIL is documentation and UI copy.

export const CLAUDE_RECIPE = Object.freeze({
  stockMs: 45000,
  assemblyMs: 8000,
  ritualMs: 6000,
  stock: Object.freeze(['bottled_water', 'pork', 'shrimp', 'seasoning']),
  garnish: Object.freeze(['rice_noodles', 'herbs', 'peanuts', 'sesame_cracker']),
});

export const RECIPE_DETAIL = Object.freeze({
  id: 'mi_quang_tom_thit',
  name: Object.freeze({ vi: 'Mì Quảng tôm thịt', en: 'Pork-and-shrimp mì Quảng' }),
  servingStyle: 'shallow-broth',
  summary: Object.freeze({
    vi: 'Mì gạo bản rộng, tôm và thịt heo, nước dùng ít mà đậm, ăn cùng rau sống, đậu phộng và bánh tráng mè.',
    en: 'Wide rice noodles with shrimp and pork in a small amount of concentrated broth, served with fresh herbs, peanuts and sesame rice cracker.',
  }),
  stages: Object.freeze([
    Object.freeze({ id: 'setup', label: Object.freeze({ vi: 'Dựng bếp', en: 'Set up the stove' }),
      items: Object.freeze(['stove_frame', 'pot', 'lighter']), fuelAnyOf: Object.freeze(['firewood', 'charcoal']) }),
    Object.freeze({ id: 'stock', label: Object.freeze({ vi: 'Nấu nước dùng và nhưn', en: 'Cook the broth and topping' }),
      items: Object.freeze(['bottled_water', 'pork', 'shrimp', 'seasoning']) }),
    Object.freeze({ id: 'assembly', label: Object.freeze({ vi: 'Thêm mì và đồ ăn kèm', en: 'Add noodles and garnish' }),
      items: Object.freeze(['rice_noodles', 'herbs', 'peanuts', 'sesame_cracker']) }),
    Object.freeze({ id: 'serve', label: Object.freeze({ vi: 'Múc ra tô', en: 'Serve' }),
      items: Object.freeze(['bowl_set']) }),
  ]),
  realDishNotes: Object.freeze([
    Object.freeze({ type: 'real-dish', claim: 'Mi Quang uses rice-flour noodles, with turmeric colour in some recipes.', sourceIds: Object.freeze(['michelin_2024', 'danang_tourism_2019']) }),
    Object.freeze({ type: 'real-dish', claim: 'The dish is less soupy than pho; broth is ladled only to about the top of the noodles.', sourceIds: Object.freeze(['vns_ong_tao_2025']) }),
    Object.freeze({ type: 'real-dish', claim: 'Toppings and proteins vary widely by cook and place, so no single recipe is the correct one.', sourceIds: Object.freeze(['laodong_2024', 'vns_story_2016']) }),
    Object.freeze({ type: 'real-dish', claim: 'Mi Quang was reported added to the national intangible heritage list in August 2024.', sourceIds: Object.freeze(['vneconomy_heritage_2024', 'sggp_heritage_2024']) }),
  ]),
  gameAbstractions: Object.freeze([
    Object.freeze({ type: 'game-fiction', claim: 'Bottled water and one seasoning pack stand in for stewing a bone stock.', sourceIds: Object.freeze(['project_contract']) }),
    Object.freeze({ type: 'game-fiction', claim: 'Fixed item list, 45 second and 8 second timers, and one portable bowl are game rules.', sourceIds: Object.freeze(['project_brief']) }),
    Object.freeze({ type: 'game-fiction', claim: 'Offering the bowl and bun at an altar to release the pursuer is invented for this game and is not a real prescribed ritual.', sourceIds: Object.freeze(['project_brief']) }),
  ]),
  // Documentation only. No item ID, no shop stock, no objective, no quest.
  optionalVariants: Object.freeze([
    Object.freeze({
      id: 'quail_egg_variant',
      itemId: null,
      gameplay: 'none',
      note: Object.freeze({
        vi: 'Ngoài đời nhiều tô có thêm trứng cút; trong game đây chỉ là chi tiết hình ảnh tùy chọn.',
        en: 'Many real bowls add quail eggs; in this game that is at most an optional visual detail.',
      }),
      sourceIds: Object.freeze(['michelin_2024', 'vns_ong_tao_2025', 'laodong_2024']),
    }),
  ]),
});

export const FICTION_NOTICE = Object.freeze({
  vi: 'Mì Quảng là món ăn có thật. Bàn thờ, việc dâng mì Quảng và bánh bao, ma và luật chơi trong game đều là hư cấu, không phải nghi lễ có thật.',
  en: 'Mì Quảng is a real dish. The altar, offering the noodles and bánh bao, the ghosts and the rules here are fiction, not a real ritual.',
});
