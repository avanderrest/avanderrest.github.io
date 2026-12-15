(function () {
  const STORAGE_KEY = "weeklyShopPlanner.v1";

  const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const AISLES = ["Produce", "Meat/Fish/Alternatives", "Dairy/Chilled", "Tins/Jars/Spices", "Bakery"];

  const aisleKeywords = {
    "Produce": [
      "broccoli", "tenderstem", "potato", "potatoes", "new potato", "green beans", "beans",
      "spinach", "tomato", "cucumber", "salad", "lettuce", "pepper", "courgette", "carrot",
      "onion", "garlic", "lemon", "lime", "spring onion", "veg", "vegetable", "cabbage",
      "kale", "mushroom", "pitta", "pittas", "bread", "roll", "wrap", "couscous", "fruit",
      "apple", "banana", "herb", "chilli", "chili", "parsley", "coriander", "ginger",
      "cauliflower", "lentil", "rice"
    ],
    "Meat/Fish/Alternatives": [
      "chicken", "pork", "beef", "mince", "turkey", "basa", "fish", "salmon", "prawns",
      "tuna", "cod", "haddock", "tofu", "chickpea", "beans", "lentils", "egg", "eggs"
    ],
    "Dairy/Chilled": [
      "milk", "yoghurt", "yogurt", "cheese", "parmesan", "feta", "butter", "spread",
      "cream", "egg", "eggs", "hummus"
    ],
    "Bakery": ["pitta", "pittas", "roll", "wrap", "bread", "crumpet"],
    "Tins/Jars/Spices": [
      "tinned", "tin", "canned", "chopped tomatoes", "tomatoes", "passata", "curry paste",
      "soy sauce", "spice", "stock", "beans", "chickpeas", "sweetcorn", "jars", "paste"
    ]
  };

  // Suggest quantity (and calories hint) when adding ingredients in Meal Builder
  const ingredientSuggestions = {
    "chicken breast": { quantity: "300g", calories: 330, aisle: "Meat/Fish/Alternatives" },
    "pork medallions": { quantity: "300g", calories: 360, aisle: "Meat/Fish/Alternatives" },
    "lean beef mince 5%": { quantity: "350g", calories: 595, aisle: "Meat/Fish/Alternatives" },
    "basa fillets": { quantity: "2 fillets", calories: 320, aisle: "Meat/Fish/Alternatives" },
    "prawns": { quantity: "250g", calories: 170, aisle: "Meat/Fish/Alternatives" },
    "tuna in spring water": { quantity: "2 tins", calories: 220, aisle: "Tins/Jars/Spices" },
    "tenderstem broccoli": { quantity: "200g", calories: 60, aisle: "Produce" },
    "broccoli": { quantity: "200g", calories: 60, aisle: "Produce" },
    "new potatoes": { quantity: "400g", calories: 300, aisle: "Produce" },
    "potatoes": { quantity: "500g", calories: 375, aisle: "Produce" },
    "baking potatoes": { quantity: "2 large", calories: 520, aisle: "Produce" },
    "spinach": { quantity: "120g", calories: 30, aisle: "Produce" },
    "mushrooms": { quantity: "250g", calories: 60, aisle: "Produce" },
    "mixed greens": { quantity: "350g", calories: 120, aisle: "Produce" },
    "stir fry vegetables": { quantity: "300g", calories: 90, aisle: "Produce" },
    "mediterranean veg": { quantity: "500g", calories: 180, aisle: "Produce" },
    "cauliflower": { quantity: "500g", calories: 125, aisle: "Produce" },
    "butternut squash": { quantity: "300g", calories: 90, aisle: "Produce" },
    "carrots and peas": { quantity: "200g", calories: 80, aisle: "Produce" },
    "onion and garlic": { quantity: "1 portion", calories: 40, aisle: "Produce" },
    "dry pasta": { quantity: "180g", calories: 630, aisle: "Tins/Jars/Spices" },
    "egg noodles": { quantity: "2 nests", calories: 380, aisle: "Tins/Jars/Spices" },
    "noodles": { quantity: "2 nests", calories: 380, aisle: "Tins/Jars/Spices" },
    "dry basmati rice": { quantity: "150g", calories: 525, aisle: "Tins/Jars/Spices" },
    "risotto rice": { quantity: "200g dry", calories: 700, aisle: "Tins/Jars/Spices" },
    "dry couscous": { quantity: "160g", calories: 520, aisle: "Tins/Jars/Spices" },
    "chopped tomatoes": { quantity: "400g tin", calories: 96, aisle: "Tins/Jars/Spices" },
    "tinned chopped tomatoes": { quantity: "400g tin", calories: 96, aisle: "Tins/Jars/Spices" },
    "chickpeas": { quantity: "400g tin", calories: 260, aisle: "Tins/Jars/Spices" },
    "kidney beans": { quantity: "400g tin", calories: 240, aisle: "Tins/Jars/Spices" },
    "baked beans": { quantity: "1 tin", calories: 250, aisle: "Tins/Jars/Spices" },
    "sweetcorn": { quantity: "165g", calories: 120, aisle: "Tins/Jars/Spices" },
    "red lentils": { quantity: "120g dry", calories: 420, aisle: "Tins/Jars/Spices" },
    "curry paste": { quantity: "40g", calories: 60, aisle: "Tins/Jars/Spices" },
    "soy sauce": { quantity: "1 tbsp", calories: 10, aisle: "Tins/Jars/Spices" },
    "olive oil": { quantity: "1 tsp", calories: 40, aisle: "Tins/Jars/Spices" },
    "reduced-fat cheese": { quantity: "40g", calories: 140, aisle: "Dairy/Chilled" },
    "soft cheese or yoghurt sauce": { quantity: "60g", calories: 90, aisle: "Dairy/Chilled" },
    "light mayo/yoghurt": { quantity: "30g", calories: 60, aisle: "Dairy/Chilled" },
    "butter/spread": { quantity: "10g", calories: 70, aisle: "Dairy/Chilled" },
    "side salad": { quantity: "1 bag", calories: 30, aisle: "Produce" }
  };

  const seededStaples = [
    { id: "staple-rice", name: "Dry white basmati rice", caloriesPerUnit: 350, unit: "per 100g dry" },
    { id: "staple-pasta", name: "Dry pasta", caloriesPerUnit: 350, unit: "per 100g dry" },
    { id: "staple-tomatoes", name: "Tinned chopped tomatoes", caloriesPerUnit: 24, unit: "per 100g" },
    { id: "staple-olive-oil", name: "Olive oil", caloriesPerUnit: 899, unit: "per 100g" },
    { id: "staple-bread-rolls", name: "Bread rolls / pittas", caloriesPerUnit: 250, unit: "per unit (approx.)" },
    { id: "staple-soy-sauce", name: "Soy sauce", caloriesPerUnit: 53, unit: "per 100ml" },
    { id: "staple-curry-paste", name: "Curry paste", caloriesPerUnit: 120, unit: "per 100g" }
  ];

  const seededMeals = [
    {
      id: "meal-basa-broccoli-potatoes",
      title: "Baked basa, tenderstem broccoli & new potatoes",
      cuisine: "British comfort",
      prepTime: "30 min",
      votes: 0,
      ingredients: [
        { name: "Basa fillets", quantity: "2 fillets", calories: 320, inCupboard: false, aisle: "Meat/Fish/Alternatives" },
        { name: "Tenderstem broccoli", quantity: "200g", calories: 60, inCupboard: false, aisle: "Produce" },
        { name: "New potatoes", quantity: "400g", calories: 300, inCupboard: false, aisle: "Produce" },
        { name: "Olive oil", quantity: "1 tsp", calories: 40, inCupboard: true, aisle: "Tins/Jars/Spices" }
      ]
    },
    {
      id: "meal-chicken-stir-fry",
      title: "Chicken stir fry & noodles",
      cuisine: "Thai/East Asian",
      prepTime: "25 min",
      votes: 0,
      ingredients: [
        { name: "Chicken breast", quantity: "300g", calories: 330, inCupboard: false, aisle: "Meat/Fish/Alternatives" },
        { name: "Stir fry vegetables", quantity: "300g", calories: 90, inCupboard: false, aisle: "Produce" },
        { name: "Egg noodles", quantity: "2 nests", calories: 380, inCupboard: false, aisle: "Tins/Jars/Spices" },
        { name: "Soy sauce", quantity: "1 tbsp", calories: 10, inCupboard: true, aisle: "Tins/Jars/Spices" }
      ]
    },
    {
      id: "meal-pork-mash-broccoli",
      title: "Pork medallions, mash & tenderstem broccoli",
      cuisine: "British comfort",
      prepTime: "30 min",
      votes: 0,
      ingredients: [
        { name: "Pork medallions", quantity: "300g", calories: 360, inCupboard: false, aisle: "Meat/Fish/Alternatives" },
        { name: "Potatoes", quantity: "500g", calories: 375, inCupboard: false, aisle: "Produce" },
        { name: "Tenderstem broccoli", quantity: "200g", calories: 60, inCupboard: false, aisle: "Produce" },
        { name: "Butter/spread", quantity: "10g", calories: 70, inCupboard: false, aisle: "Dairy/Chilled" }
      ]
    },
    {
      id: "meal-tuna-sweetcorn-pasta",
      title: "Tuna & sweetcorn pasta",
      cuisine: "British comfort",
      prepTime: "20 min",
      votes: 0,
      ingredients: [
        { name: "Dry pasta", quantity: "180g", calories: 630, inCupboard: true, aisle: "Tins/Jars/Spices" },
        { name: "Tuna in spring water", quantity: "2 tins", calories: 220, inCupboard: false, aisle: "Tins/Jars/Spices" },
        { name: "Sweetcorn", quantity: "165g", calories: 120, inCupboard: false, aisle: "Tins/Jars/Spices" },
        { name: "Light mayo/yoghurt", quantity: "30g", calories: 60, inCupboard: false, aisle: "Dairy/Chilled" }
      ]
    },
    {
      id: "meal-chickpea-spinach-curry",
      title: "Chickpea & spinach curry + rice",
      cuisine: "Indian",
      prepTime: "30 min",
      votes: 0,
      ingredients: [
        { name: "Chickpeas", quantity: "400g tin", calories: 260, inCupboard: false, aisle: "Tins/Jars/Spices" },
        { name: "Spinach", quantity: "120g", calories: 30, inCupboard: false, aisle: "Produce" },
        { name: "Curry paste", quantity: "60g", calories: 72, inCupboard: true, aisle: "Tins/Jars/Spices" },
        { name: "Chopped tomatoes", quantity: "400g tin", calories: 96, inCupboard: true, aisle: "Tins/Jars/Spices" },
        { name: "Dry basmati rice", quantity: "150g", calories: 525, inCupboard: true, aisle: "Tins/Jars/Spices" }
      ]
    },
    {
      id: "meal-super-greens-stirfry",
      title: "Super greens stir fry",
      cuisine: "Thai/East Asian",
      prepTime: "20 min",
      votes: 0,
      ingredients: [
        { name: "Mixed greens", quantity: "350g", calories: 120, inCupboard: false, aisle: "Produce" },
        { name: "Firm tofu or chicken", quantity: "250g", calories: 280, inCupboard: false, aisle: "Meat/Fish/Alternatives" },
        { name: "Noodles", quantity: "1 nest", calories: 190, inCupboard: false, aisle: "Tins/Jars/Spices" },
        { name: "Soy sauce", quantity: "1 tbsp", calories: 10, inCupboard: true, aisle: "Tins/Jars/Spices" }
      ]
    },
    {
      id: "meal-cottage-pie",
      title: "Cottage pie with cauliflower mash",
      cuisine: "British comfort",
      prepTime: "40 min",
      votes: 0,
      ingredients: [
        { name: "Lean beef mince 5%", quantity: "400g", calories: 680, inCupboard: false, aisle: "Meat/Fish/Alternatives" },
        { name: "Carrots and peas", quantity: "200g", calories: 80, inCupboard: false, aisle: "Produce" },
        { name: "Cauliflower", quantity: "500g", calories: 125, inCupboard: false, aisle: "Produce" },
        { name: "Chopped tomatoes", quantity: "200g", calories: 48, inCupboard: true, aisle: "Tins/Jars/Spices" }
      ]
    },
    {
      id: "meal-beef-bolognese",
      title: "Beef mince bolognese & pasta",
      cuisine: "Mediterranean",
      prepTime: "35 min",
      votes: 0,
      ingredients: [
        { name: "Lean beef mince 5%", quantity: "350g", calories: 595, inCupboard: false, aisle: "Meat/Fish/Alternatives" },
        { name: "Dry pasta", quantity: "180g", calories: 630, inCupboard: true, aisle: "Tins/Jars/Spices" },
        { name: "Chopped tomatoes", quantity: "400g tin", calories: 96, inCupboard: true, aisle: "Tins/Jars/Spices" },
        { name: "Onion and garlic", quantity: "1 portion", calories: 40, inCupboard: false, aisle: "Produce" }
      ]
    },
    {
      id: "meal-lentil-dahl",
      title: "Red lentil dahl & basmati rice",
      cuisine: "Indian",
      prepTime: "30 min",
      votes: 0,
      ingredients: [
        { name: "Red lentils", quantity: "200g dry", calories: 700, inCupboard: false, aisle: "Tins/Jars/Spices" },
        { name: "Curry paste or spices", quantity: "40g", calories: 60, inCupboard: true, aisle: "Tins/Jars/Spices" },
        { name: "Chopped tomatoes", quantity: "400g tin", calories: 96, inCupboard: true, aisle: "Tins/Jars/Spices" },
        { name: "Dry basmati rice", quantity: "150g", calories: 525, inCupboard: true, aisle: "Tins/Jars/Spices" }
      ]
    },
    {
      id: "meal-roast-med-veg",
      title: "Roasted med veg & chickpeas with couscous",
      cuisine: "Mediterranean",
      prepTime: "35 min",
      votes: 0,
      ingredients: [
        { name: "Mediterranean veg", quantity: "500g", calories: 180, inCupboard: false, aisle: "Produce" },
        { name: "Chickpeas", quantity: "400g tin", calories: 260, inCupboard: false, aisle: "Tins/Jars/Spices" },
        { name: "Dry couscous", quantity: "160g", calories: 520, inCupboard: false, aisle: "Tins/Jars/Spices" },
        { name: "Olive oil", quantity: "2 tsp", calories: 80, inCupboard: true, aisle: "Tins/Jars/Spices" }
      ]
    },
    {
      id: "meal-beef-lentil-chilli",
      title: "Beef & lentil chilli",
      cuisine: "Mexican-inspired",
      prepTime: "35 min",
      votes: 0,
      ingredients: [
        { name: "Lean beef mince 5%", quantity: "300g", calories: 510, inCupboard: false, aisle: "Meat/Fish/Alternatives" },
        { name: "Red lentils", quantity: "120g dry", calories: 420, inCupboard: false, aisle: "Tins/Jars/Spices" },
        { name: "Chopped tomatoes", quantity: "400g tin", calories: 96, inCupboard: true, aisle: "Tins/Jars/Spices" },
        { name: "Kidney beans", quantity: "400g tin", calories: 240, inCupboard: false, aisle: "Tins/Jars/Spices" }
      ]
    },
    {
      id: "meal-mushroom-spinach-pasta",
      title: "Mushroom & spinach pasta",
      cuisine: "Mediterranean",
      prepTime: "20 min",
      votes: 0,
      ingredients: [
        { name: "Dry pasta", quantity: "180g", calories: 630, inCupboard: true, aisle: "Tins/Jars/Spices" },
        { name: "Mushrooms", quantity: "250g", calories: 60, inCupboard: false, aisle: "Produce" },
        { name: "Spinach", quantity: "120g", calories: 30, inCupboard: false, aisle: "Produce" },
        { name: "Soft cheese or yoghurt sauce", quantity: "60g", calories: 90, inCupboard: false, aisle: "Dairy/Chilled" }
      ]
    },
    {
      id: "meal-loaded-jacket-potatoes",
      title: "Loaded jacket potatoes",
      cuisine: "British comfort",
      prepTime: "40 min",
      votes: 0,
      ingredients: [
        { name: "Baking potatoes", quantity: "2 large", calories: 520, inCupboard: false, aisle: "Produce" },
        { name: "Baked beans", quantity: "1 tin", calories: 250, inCupboard: false, aisle: "Tins/Jars/Spices" },
        { name: "Side salad", quantity: "1 bag", calories: 30, inCupboard: false, aisle: "Produce" },
        { name: "Reduced-fat cheese", quantity: "40g", calories: 140, inCupboard: false, aisle: "Dairy/Chilled" }
      ]
    },
    {
      id: "meal-garlic-prawn-noodles",
      title: "Garlic prawn noodles",
      cuisine: "Thai/East Asian",
      prepTime: "20 min",
      votes: 0,
      ingredients: [
        { name: "Prawns", quantity: "250g", calories: 170, inCupboard: false, aisle: "Meat/Fish/Alternatives" },
        { name: "Noodles", quantity: "2 nests", calories: 380, inCupboard: false, aisle: "Tins/Jars/Spices" },
        { name: "Tenderstem broccoli", quantity: "150g", calories: 45, inCupboard: false, aisle: "Produce" },
        { name: "Soy sauce and garlic", quantity: "1 portion", calories: 20, inCupboard: true, aisle: "Tins/Jars/Spices" }
      ]
    },
    {
      id: "meal-squash-risotto",
      title: "Squash & cauliflower risotto",
      cuisine: "Mediterranean",
      prepTime: "40 min",
      votes: 0,
      ingredients: [
        { name: "Risotto rice", quantity: "200g dry", calories: 700, inCupboard: true, aisle: "Tins/Jars/Spices" },
        { name: "Butternut squash", quantity: "300g", calories: 90, inCupboard: false, aisle: "Produce" },
        { name: "Cauliflower", quantity: "200g", calories: 50, inCupboard: false, aisle: "Produce" },
        { name: "Stock and seasoning", quantity: "1 portion", calories: 30, inCupboard: true, aisle: "Tins/Jars/Spices" }
      ]
    }
  ];

  function uid(prefix) {
    return prefix + "-" + Math.random().toString(36).slice(2, 9);
  }

  function defaultState() {
    return {
      settings: {
        people: [
          { id: "p1", name: "Person 1", daily: 1300 }
        ],
        bufferPercent: 55
      },
      staples: JSON.parse(JSON.stringify(seededStaples)),
      meals: JSON.parse(JSON.stringify(seededMeals)),
      plan: {
        Monday: null,
        Tuesday: null,
        Wednesday: null,
        Thursday: null,
        Friday: null,
        Saturday: null,
        Sunday: null
      },
      shoppingChecks: {}
    };
  }

  let state = loadState();
  let currentMealFilter = "All";
  let editingMealId = null;
  let ingredientDrafts = [];
  let selectedPlanDay = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      // Migrate old Amber/Mark format
      if (parsed.settings && (parsed.settings.personADaily != null || parsed.settings.personBDaily != null)) {
        parsed.settings.people = [
          { id: "p1", name: "Amber", daily: Number(parsed.settings.personADaily) || 1300 },
          { id: "p2", name: "Mark", daily: Number(parsed.settings.personBDaily) || 1650 }
        ];
        delete parsed.settings.personADaily;
        delete parsed.settings.personBDaily;
      }
      const base = defaultState();
      const merged = {
        ...base,
        ...parsed,
        settings: { ...base.settings, ...(parsed.settings || {}) },
        staples: Array.isArray(parsed.staples) && parsed.staples.length ? parsed.staples : base.staples,
        meals: Array.isArray(parsed.meals) && parsed.meals.length ? parsed.meals : base.meals,
        plan: { ...base.plan, ...(parsed.plan || {}) },
        shoppingChecks: parsed.shoppingChecks || {}
      };
      if (!Array.isArray(merged.settings.people) || merged.settings.people.length === 0) {
        merged.settings.people = base.settings.people;
      }
      return merged;
    } catch (err) {
      console.error("Failed to load state", err);
      return defaultState();
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function getMealById(id) {
    return state.meals.find((meal) => meal.id === id) || null;
  }

  function mealCalories(meal) {
    const total = meal.ingredients.reduce((sum, ing) => sum + Number(ing.calories || 0), 0);
    const cupboard = meal.ingredients.filter((ing) => ing.inCupboard).reduce((sum, ing) => sum + Number(ing.calories || 0), 0);
    return {
      total,
      cupboard,
      fresh: total - cupboard
    };
  }

  function plannedCaloriesTotal() {
    return DAYS.reduce((sum, day) => {
      const meal = state.plan[day] ? getMealById(state.plan[day].mealId) : null;
      if (!meal) return sum;
      const mult = state.plan[day].leftovers ? 2 : 1;
      return sum + (mealCalories(meal).total * mult);
    }, 0);
  }

  function weekNumbers() {
    const people = Array.isArray(state.settings.people) ? state.settings.people : [];
    const dailySum = people.reduce((sum, p) => sum + (Number(p.daily) || 0), 0);
    const pool = dailySum * 7;
    const buffer = Math.round(pool * (Number(state.settings.bufferPercent) / 100));
    const dinnerAllowance = pool - buffer;
    return { pool, buffer, dinnerAllowance };
  }

  function inferAisle(name) {
    const lower = String(name || "").toLowerCase();
    for (const [aisle, words] of Object.entries(aisleKeywords)) {
      if (words.some((word) => lower.includes(word))) return aisle;
    }
    return "Produce";
  }

  function buildStaplesInUse() {
    // Collect cupboard ingredients used by meals in the active plan
    const map = new Map();

    for (const day of DAYS) {
      const slot = state.plan[day];
      if (!slot) continue;
      const meal = getMealById(slot.mealId);
      if (!meal) continue;

      const mult = slot.leftovers ? 2 : 1;
      for (const ing of meal.ingredients) {
        if (!ing.inCupboard) continue;
        const key = ing.name.toLowerCase();
        const existing = map.get(key);
        if (existing) {
          existing.count += 1 * mult;
          existing.meals = Array.from(new Set([...existing.meals, meal.title]));
        } else {
          map.set(key, {
            name: ing.name,
            quantity: ing.quantity,
            calories: Number(ing.calories || 0) * mult,
            meals: [meal.title],
            count: 1 * mult,
            day: slot.day || day
          });
        }
      }
    }

    const items = Array.from(map.values());
    items.sort((a, b) => a.name.localeCompare(b.name));
    return items;
  }

  function buildShoppingList() {
    const map = new Map();

    for (const day of DAYS) {
      const slot = state.plan[day];
      if (!slot) continue;
      const meal = getMealById(slot.mealId);
      if (!meal) continue;

      const mult = slot.leftovers ? 2 : 1;
      for (const ing of meal.ingredients) {
        if (ing.inCupboard) continue;
        const key = `${ing.name.toLowerCase()}__${ing.aisle || inferAisle(ing.name)}`;
        const existing = map.get(key);
        if (existing) {
          existing.count += 1 * mult;
          existing.meals = Array.from(new Set([...existing.meals, meal.title]));
        } else {
          map.set(key, {
            name: ing.name,
            aisle: ing.aisle || inferAisle(ing.name),
            quantity: ing.quantity,
            calories: Number(ing.calories || 0) * mult,
            meals: [meal.title],
            count: 1 * mult
          });
        }
      }
    }

    const groups = {};
    for (const aisle of AISLES) groups[aisle] = [];
    for (const item of map.values()) {
      groups[item.aisle].push(item);
    }
    for (const aisle of AISLES) {
      groups[aisle].sort((a, b) => a.name.localeCompare(b.name));
    }
    return groups;
  }

  function escapeHtml(str) {
    return String(str)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function formatKcal(n) {
    return `${Math.round(n)} kcal`;
  }

  function renderPeople() {
    const wrap = document.getElementById("peopleList");
    if (!wrap) return;
    const people = Array.isArray(state.settings.people) ? state.settings.people : [];
    wrap.innerHTML = people.map((p, idx) => `
      <div class="person-row" data-person-id="${escapeHtml(p.id)}">
        <div class="field-group">
          <label for="personName-${escapeHtml(p.id)}">Name (optional)</label>
          <input id="personName-${escapeHtml(p.id)}" type="text" data-person-field="name" data-person-id="${escapeHtml(p.id)}" value="${escapeHtml(p.name || "")}" placeholder="e.g. Alex">
        </div>
        <div class="field-group">
          <label for="personDaily-${escapeHtml(p.id)}">Daily calories</label>
          <input id="personDaily-${escapeHtml(p.id)}" type="number" min="800" max="4000" step="10" data-person-field="daily" data-person-id="${escapeHtml(p.id)}" value="${Number(p.daily) || 0}">
        </div>
        <div class="person-row-actions">
          <button class="btn btn-ghost" type="button" data-remove-person="${escapeHtml(p.id)}" ${people.length <= 1 ? "disabled title=\"Keep at least one person\"" : ""}>Remove</button>
        </div>
      </div>
    `).join("");
  }

  function renderBudget() {
    const nums = weekNumbers();
    const planned = plannedCaloriesTotal();
    const remaining = nums.dinnerAllowance - planned;
    const pct = nums.dinnerAllowance > 0 ? Math.min(100, Math.max(0, (planned / nums.dinnerAllowance) * 100)) : 0;

    renderPeople();
    const bufEl = document.getElementById("bufferPercent");
    if (bufEl) bufEl.value = state.settings.bufferPercent;
    const bpl = document.getElementById("bufferPercentLabel");
    if (bpl) bpl.textContent = `${state.settings.bufferPercent}%`;

    const wp = document.getElementById("weeklyPoolValue");
    const bv = document.getElementById("bufferValue");
    const da = document.getElementById("dinnerAllowanceValue");
    const pc = document.getElementById("plannedCaloriesValue");
    if (wp) wp.textContent = formatKcal(nums.pool);
    if (bv) bv.textContent = formatKcal(nums.buffer);
    if (da) da.textContent = formatKcal(nums.dinnerAllowance);
    if (pc) pc.textContent = `${formatKcal(planned)} / ${formatKcal(nums.dinnerAllowance)}`;

    const pf = document.getElementById("progressFill");
    if (pf) pf.style.width = `${pct}%`;

    const track = document.getElementById("progressTrack");
    const pill = document.getElementById("remainingPill");
    if (track) track.setAttribute("aria-valuenow", String(Math.round(pct)));

    if (remaining >= 0) {
      if (pill) { pill.className = "pill"; pill.textContent = `Remaining ${formatKcal(remaining)}`; }
      const ch = document.getElementById("calorieHint");
      if (ch) ch.textContent = "You still have room in your dinner plan allowance.";
    } else {
      if (pill) { pill.className = "pill danger"; pill.textContent = `Over by ${formatKcal(Math.abs(remaining))}`; }
      const ch = document.getElementById("calorieHint");
      if (ch) ch.textContent = "You are over the dinner plan allowance. Swap in lighter meals or reduce portions.";
    }

    const sp = document.getElementById("stickyPlanned");
    const sr = document.getElementById("stickyRemaining");
    if (sp) sp.textContent = `Planned ${formatKcal(planned)} / ${formatKcal(nums.dinnerAllowance)}`;
    if (sr) {
      sr.className = remaining >= 0 ? "pill" : "pill danger";
      sr.textContent = remaining >= 0 ? `Remaining ${formatKcal(remaining)}` : `Over by ${formatKcal(Math.abs(remaining))}`;
    }

    const bis = document.getElementById("budgetInlineSummary");
    if (bis) {
      const peopleCount = (state.settings.people || []).length;
      bis.textContent = `${peopleCount} person${peopleCount === 1 ? "" : "s"} · Pool ${formatKcal(nums.pool)} · Buffer ${state.settings.bufferPercent}% (${formatKcal(nums.buffer)}) · Allowance ${formatKcal(nums.dinnerAllowance)}`;
    }
  }

  function renderPlan() {
    const wrap = document.getElementById("planGrid");
    wrap.innerHTML = "";

    for (const day of DAYS) {
      const slot = state.plan[day];
      const meal = slot ? getMealById(slot.mealId) : null;
      const isSelected = selectedPlanDay === day;
      const card = document.createElement("div");
      card.className = "day-card" + (meal ? "" : " day-card-empty") + (isSelected ? " day-card-selected" : "");
      card.setAttribute("data-pick-day", day);
      card.tabIndex = 0;
      card.setAttribute("role", "button");
      card.setAttribute("aria-pressed", isSelected ? "true" : "false");

      const mealBlock = meal
        ? `
          <div class="day-meal">
            <h4>${escapeHtml(meal.title)}</h4>
            <p class="day-meal-meta"><strong>${escapeHtml(meal.cuisine)}</strong> · ${escapeHtml(meal.prepTime)}</p>
            <p class="day-meal-kcal">${formatKcal(mealCalories(meal).total)} per cook${slot.leftovers ? " · leftovers (×2)" : ""}</p>
          </div>
        `
        : `
          <div class="day-meal day-meal-empty">
            <p class="muted">No meal planned</p>
          </div>
        `;

      card.innerHTML = `
        <header class="day-card-head">
          <div>
            <p class="eyebrow">${day}</p>
            <h3 class="day-title">${meal ? "Planned" : "Empty"}</h3>
          </div>
          <div class="day-kcal">${meal ? formatKcal(mealCalories(meal).total * (slot.leftovers ? 2 : 1)) : "—"}</div>
        </header>
        ${mealBlock}
        <div class="day-actions" data-day-actions="${day}">
          ${meal ? `
            <label class="checkbox-inline day-leftovers">
              <input type="checkbox" data-leftovers="${day}" ${slot && slot.leftovers ? "checked" : ""}>
              <span>Leftovers (×2)</span>
            </label>
            <button class="btn btn-soft btn-sm" type="button" data-clear-day="${day}">Remove</button>
          ` : `
            <span class="muted small-note">${isSelected ? "Picking…" : "Click to pick a meal"}</span>
          `}
        </div>
      `;
      wrap.appendChild(card);
    }
  }

  function getFilteredMeals() {
    const nums = weekNumbers();
    const remaining = nums.dinnerAllowance - plannedCaloriesTotal();
    const onlyFit = document.getElementById("budgetFilterToggle").checked;

    return state.meals.filter((meal) => {
      const cuisineOk = currentMealFilter === "All" || meal.cuisine === currentMealFilter;
      const fitOk = !onlyFit || mealCalories(meal).total <= Math.max(remaining, 0);
      return cuisineOk && fitOk;
    });
  }

  function renderMealFilters() {
    const select = document.getElementById("cuisineFilter");
    const cuisines = ["All", ...Array.from(new Set(state.meals.map((meal) => meal.cuisine)))];
    select.innerHTML = cuisines.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
    select.value = currentMealFilter;
  }

  function renderMeals() {
    renderMealFilters();
    const wrap = document.getElementById("mealGrid");
    if (!wrap) return;
    const meals = getFilteredMeals();

    const heading = document.getElementById("mealsTitle");
    if (heading) heading.textContent = selectedPlanDay ? `Pick a meal for ${selectedPlanDay}` : "Pick meals";

    if (!meals.length) {
      wrap.innerHTML = `<div class="meal-card"><p class="muted">No meals match your current filters. Try another cuisine or turn off the remaining-budget filter.</p></div>`;
      return;
    }

    wrap.innerHTML = meals.map((meal) => {
      const cals = mealCalories(meal);
      const assignControl = selectedPlanDay
        ? `<button class="btn btn-primary btn-sm" type="button" data-quick-assign-day="${selectedPlanDay}" data-quick-assign-meal="${meal.id}">Add to ${escapeHtml(selectedPlanDay)}</button>`
        : `<label class="inline-field" style="min-width: 160px;">
              <span>Add to day</span>
              <select data-assign-day="${meal.id}">
                <option value="">Choose day…</option>
                ${DAYS.map((day) => `<option value="${day}">${day}</option>`).join("")}
              </select>
            </label>`;
      return `
        <article class="meal-card">
          <div class="meal-card-top">
            <div>
              <p class="eyebrow">${escapeHtml(meal.cuisine)}</p>
              <h3>${escapeHtml(meal.title)}</h3>
            </div>
          </div>
          <div class="tag-row">
            <span class="tag">${escapeHtml(meal.prepTime)}</span>
            <span class="tag">Total ${formatKcal(cals.total)}</span>
          </div>
          <div class="kcal-split compact-kcal">
            <span><strong>Fresh</strong> ${formatKcal(cals.fresh)}</span>
            <span><strong>Cupboard</strong> ${formatKcal(cals.cupboard)}</span>
          </div>
          <details class="ingredients-toggle">
            <summary>Ingredients (${meal.ingredients.length})</summary>
            <ul class="ingredient-list compact-ingredients">
              ${meal.ingredients.map((ing) => `
                <li>
                  <span>${escapeHtml(ing.name)} — ${escapeHtml(ing.quantity)}</span>
                  <span>${formatKcal(ing.calories)}${ing.inCupboard ? " · cupboard" : ""}</span>
                </li>
              `).join("")}
            </ul>
          </details>
          <div class="meal-actions">
            ${assignControl}
            <button class="btn btn-soft btn-sm" type="button" data-duplicate-meal="${meal.id}">Duplicate</button>
          </div>
        </article>
      `;
    }).join("");
  }

  function renderShoppingList() {
    const wrap = document.getElementById("shoppingList");
    const groups = buildShoppingList();
    const staples = buildStaplesInUse();
    let html = "";

    for (const aisle of AISLES) {
      const items = groups[aisle];
      if (!items.length) continue;

      html += `
        <div class="shopping-group">
          <div class="shopping-group-head">
            <div>
              <p class="eyebrow">${escapeHtml(aisle)}</p>
              <h3>${escapeHtml(aisle)}</h3>
            </div>
          </div>
          <ul>
            ${items.map((item) => {
              const searchUrl = `https://www.sainsburys.co.uk/gol-ui/SearchResults/${encodeURIComponent(item.name)}`;
              const checkKey = `${aisle}::${item.name}`.toLowerCase();
              const checked = !!state.shoppingChecks[checkKey];
              return `
                <li>
                  <div class="shopping-row-top">
                    <div class="shopping-item-main">
                      <label>
                        <input type="checkbox" data-shop-check="${escapeHtml(checkKey)}" ${checked ? "checked" : ""}>
                        ${escapeHtml(item.name)}
                      </label>
                      <div class="muted">${escapeHtml(item.quantity)} · ${formatKcal(item.calories)} · used in ${escapeHtml(item.meals.join(", "))}</div>
                    </div>
                    <div class="shopping-links">
                      <a href="${searchUrl}" target="_blank" rel="noopener noreferrer">Search Sainsbury’s</a>
                    </div>
                  </div>
                </li>
              `;
            }).join("")}
          </ul>
        </div>
      `;
    }

    if (staples.length) {
      html += `
        <div class="shopping-group shopping-group-staples">
          <div class="shopping-group-head">
            <div>
              <p class="eyebrow">Already in cupboard</p>
              <h3>Staples</h3>
            </div>
          </div>
          <ul>
            ${staples.map((item) => {
              const searchUrl = `https://www.sainsburys.co.uk/gol-ui/SearchResults/${encodeURIComponent(item.name)}`;
              const buyKey = `staple::${item.name}`.toLowerCase();
              const buyChecked = !!state.shoppingChecks[buyKey];
              return `
                <li>
                  <div class="shopping-row-top">
                    <div class="shopping-item-main">
                      <label>
                        <input type="checkbox" data-shop-check="${escapeHtml(buyKey)}" ${buyChecked ? "checked" : ""}>
                        ${escapeHtml(item.name)}
                      </label>
                      <div class="muted">${escapeHtml(item.quantity)} · ${formatKcal(item.calories)} · used in ${escapeHtml(item.meals.join(", "))}</div>
                    </div>
                    <div class="shopping-links">
                      <a href="${searchUrl}" target="_blank" rel="noopener noreferrer">Search Sainsbury’s</a>
                    </div>
                  </div>
                </li>
              `;
            }).join("")}
          </ul>
          <p class="muted small-note">These count in calories but stay off the shop list — tick any you actually need to buy.</p>
        </div>
      `;
    }

    if (!html) {
      html = `<div class="shopping-group"><p class="muted">No shopping items yet. Add meals to your weekly plan to generate a list.</p></div>`;
    }

    wrap.innerHTML = html;
  }

  function renderAll() {
    renderBudget();
    renderPlan();
    renderMeals();
    renderShoppingList();
  }

  // --- Dialog helpers for meals/staples ---
  function openMealDialog(meal) {
    const dialog = document.getElementById("mealDialog");
    editingMealId = meal ? meal.id : null;
    document.getElementById("mealDialogTitle").textContent = meal ? "Edit meal" : "Create meal";
    document.getElementById("mealTitleInput").value = meal ? meal.title : "";
    document.getElementById("mealCuisineInput").value = meal ? meal.cuisine : "";
    document.getElementById("mealPrepInput").value = meal ? meal.prepTime : "";
    ingredientDrafts = meal
      ? JSON.parse(JSON.stringify(meal.ingredients))
      : [{ name: "", quantity: "", calories: 0, inCupboard: false, aisle: "Produce" }];
    renderIngredientRows();
    dialog.showModal();
  }

  function suggestForName(name) {
    const key = String(name || "").trim().toLowerCase();
    if (!key) return null;
    if (ingredientSuggestions[key]) return ingredientSuggestions[key];
    // simple contains match
    const found = Object.keys(ingredientSuggestions).find((k) => key.includes(k) || k.includes(key));
    return found ? ingredientSuggestions[found] : null;
  }

  function renderIngredientRows() {
    const wrap = document.getElementById("ingredientRows");
    wrap.innerHTML = "";
    ingredientDrafts.forEach((ing, idx) => {
      const row = document.createElement("div");
      row.className = "ingredient-row";
      row.innerHTML = `
        <div class="field-group">
          <label>Ingredient name</label>
          <input type="text" data-ing-field="name" data-idx="${idx}" value="${escapeHtml(ing.name)}" list="ingredient-suggest-list" required>
        </div>
        <div class="form-row">
          <div class="field-group">
            <label>Quantity / weight</label>
            <input type="text" data-ing-field="quantity" data-idx="${idx}" value="${escapeHtml(ing.quantity)}" required>
          </div>
          <div class="field-group">
            <label>Calories</label>
            <input type="number" min="0" step="1" data-ing-field="calories" data-idx="${idx}" value="${Number(ing.calories || 0)}" required>
          </div>
        </div>
        <div class="form-row">
          <div class="field-group">
            <label>Aisle</label>
            <select data-ing-field="aisle" data-idx="${idx}">
              ${AISLES.map((a) => `<option value="${a}" ${ing.aisle === a ? "selected" : ""}>${a}</option>`).join("")}
            </select>
          </div>
          <div class="field-group">
            <label>In cupboard?</label>
            <select data-ing-field="inCupboard" data-idx="${idx}">
              <option value="false" ${!ing.inCupboard ? "selected" : ""}>No (add to shopping list)</option>
              <option value="true" ${ing.inCupboard ? "selected" : ""}>Yes (cupboard staple)</option>
            </select>
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-soft" type="button" data-suggest-ing="${idx}">Suggest quantity</button>
          <button class="btn btn-ghost remove-row-btn" type="button" data-remove-ing="${idx}">Remove ingredient</button>
        </div>
      `;
      wrap.appendChild(row);
    });
    // add datalist once
    let dl = document.getElementById("ingredient-suggest-list");
    if (!dl) {
      dl = document.createElement("datalist");
      dl.id = "ingredient-suggest-list";
      document.body.appendChild(dl);
    }
    dl.innerHTML = Object.keys(ingredientSuggestions).map((k) => `<option value="${escapeHtml(k)}"></option>`).join("");
  }

  // --- Event wiring ---
  function setBudgetCollapsed(collapsed) {
    const body = document.getElementById("budgetBody");
    const btn = document.getElementById("toggleBudgetBtn");
    const summary = document.getElementById("budgetInlineSummary");
    if (!body || !btn) return;
    body.style.display = collapsed ? "none" : "";
    btn.textContent = collapsed ? "Expand" : "Collapse";
    btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
    if (summary) summary.style.display = collapsed ? "" : "none";
    if (!collapsed && summary) summary.style.display = "none";
  }

  document.getElementById("bufferPercent").addEventListener("input", (e) => {
    state.settings.bufferPercent = Number(e.target.value) || 0;
    saveState();
    renderBudget();
    renderMeals();
  });

  document.getElementById("addPersonBtn").addEventListener("click", () => {
    if (!Array.isArray(state.settings.people)) state.settings.people = [];
    state.settings.people.push({ id: uid("person"), name: "", daily: 1500 });
    saveState();
    renderBudget();
    renderMeals();
  });

  const toggleBudgetBtn = document.getElementById("toggleBudgetBtn");
  if (toggleBudgetBtn) {
    toggleBudgetBtn.addEventListener("click", () => {
      const body = document.getElementById("budgetBody");
      const isHidden = body && body.style.display === "none";
      setBudgetCollapsed(!isHidden);
    });
  }

  const budgetCard = document.querySelector(".budget-card");
  if (budgetCard) {
    document.addEventListener("click", (e) => {
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;
      const body = document.getElementById("budgetBody");
      if (!body || body.style.display === "none") return;
      if (budgetCard.contains(target)) return;
      setBudgetCollapsed(true);
    });
  }

  document.getElementById("clearPlanBtn").addEventListener("click", () => {
    state.plan = defaultState().plan;
    saveState();
    renderAll();
  });

  document.getElementById("cuisineFilter").addEventListener("change", (e) => {
    currentMealFilter = e.target.value;
    renderMeals();
  });

  document.getElementById("budgetFilterToggle").addEventListener("change", () => {
    renderMeals();
  });

  document.getElementById("shuffleMealsBtn").addEventListener("click", () => {
    for (let i = state.meals.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [state.meals[i], state.meals[j]] = [state.meals[j], state.meals[i]];
    }
    saveState();
    renderMeals();
  });

  document.getElementById("copyListBtn").addEventListener("click", async () => {
    const groups = buildShoppingList();
    const staples = buildStaplesInUse().filter((s) => state.shoppingChecks[`staple::${s.name}`.toLowerCase()]);
    const lines = ["Weekly Shopping List", ""];
    for (const aisle of AISLES) {
      if (!groups[aisle].length) continue;
      lines.push(`## ${aisle}`);
      for (const item of groups[aisle]) {
        lines.push(`- [ ] ${item.name} (${item.quantity}) — ${item.meals.join(", ")}`);
      }
      lines.push("");
    }
    if (staples.length) {
      lines.push("## Cupboard staples (ticked = need to buy)");
      for (const s of staples) {
        lines.push(`- [ ] ${s.name} (${s.quantity}) — ${s.meals.join(", ")}`);
      }
      lines.push("");
    }
    const text = lines.join("\n").trim();
    try {
      await navigator.clipboard.writeText(text);
      alert("Shopping list copied to clipboard.");
    } catch (err) {
      prompt("Copy this list:", text);
    }
  });

  document.getElementById("exportBtn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "weekly-shop-planner.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  document.getElementById("importInput").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      state = {
        ...defaultState(),
        ...parsed,
        settings: { ...defaultState().settings, ...(parsed.settings || {}) },
        plan: { ...defaultState().plan, ...(parsed.plan || {}) },
        shoppingChecks: parsed.shoppingChecks || {}
      };
      saveState();
      renderAll();
      alert("Import successful.");
    } catch (err) {
      alert("Import failed. Please choose a valid JSON export.");
    } finally {
      e.target.value = "";
    }
  });

  function setMealPickerVisible(visible) {
    const picker = document.getElementById("mealPickerSection");
    const plan = document.getElementById("weeklyPlanSection");
    if (picker) picker.style.display = visible ? "" : "none";
    if (plan) plan.style.display = visible ? "none" : "";
  }

  // Delegate clicks for dynamic content
  document.addEventListener("click", (e) => {
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;

    if (target.id === "closeMealPickerBtn" || target.closest("#closeMealPickerBtn")) {
      selectedPlanDay = null;
      setMealPickerVisible(false);
      renderPlan();
      return;
    }

    // clicking a day card (but not interactive controls inside)
    const dayCard = target.closest("[data-pick-day]");
    if (dayCard && !target.closest("button, input, select, label, a")) {
      const day = dayCard.getAttribute("data-pick-day");
      if (day) {
        selectedPlanDay = selectedPlanDay === day ? null : day;
        renderPlan();
        renderMeals();
        setMealPickerVisible(!!selectedPlanDay);
        if (selectedPlanDay) setBudgetCollapsed(true);
      }
      return;
    }

    const clearDay = target.getAttribute("data-clear-day");
    if (clearDay) {
      state.plan[clearDay] = null;
      if (selectedPlanDay === clearDay) selectedPlanDay = null;
      saveState();
      renderAll();
      return;
    }

    const dupMealId = target.getAttribute("data-duplicate-meal");
    if (dupMealId) {
      const meal = getMealById(dupMealId);
      if (!meal) return;
      openMealDialog({
        ...JSON.parse(JSON.stringify(meal)),
        id: undefined,
        title: meal.title + " (copy)",
        votes: 0
      });
      return;
    }

    const quickDay = target.getAttribute("data-quick-assign-day");
    const quickMeal = target.getAttribute("data-quick-assign-meal");
    if (quickDay && quickMeal) {
      state.plan[quickDay] = { mealId: quickMeal, leftovers: false };
      selectedPlanDay = null;
      setMealPickerVisible(false);
      saveState();
      renderAll();
      return;
    }

    const voteMealId = target.getAttribute("data-vote-meal");
    if (voteMealId) {
      const meal = getMealById(voteMealId);
      if (!meal) return;
      meal.votes = (meal.votes || 0) + 1;
      saveState();
      renderMeals();
      return;
    }

    const removeIngIdx = target.getAttribute("data-remove-ing");
    if (removeIngIdx !== null) {
      ingredientDrafts.splice(Number(removeIngIdx), 1);
      renderIngredientRows();
      return;
    }
    const suggestIdx = target.getAttribute("data-suggest-ing");
    if (suggestIdx !== null) {
      const idx = Number(suggestIdx);
      const ing = ingredientDrafts[idx];
      if (!ing) return;
      const suggestion = suggestForName(ing.name);
      if (!suggestion) {
        alert("No suggestion found for that ingredient name. Try a common name like 'chicken breast', 'dry pasta', or 'tenderstem broccoli'.");
        return;
      }
      ing.quantity = suggestion.quantity || ing.quantity;
      ing.calories = Number(suggestion.calories || ing.calories || 0);
      if (suggestion.aisle) ing.aisle = suggestion.aisle;
      renderIngredientRows();
      return;
    }

    const removePersonBtn = target.closest("[data-remove-person]");
    if (removePersonBtn) {
      const removePersonId = removePersonBtn.getAttribute("data-remove-person");
      if (!removePersonId) return;
      if (!Array.isArray(state.settings.people)) return;
      if (state.settings.people.length <= 1) return;
      state.settings.people = state.settings.people.filter((p) => p.id !== removePersonId);
      saveState();
      renderBudget();
      renderMeals();
      return;
    }
  });

  document.addEventListener("input", (e) => {
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;
    const personId = target.getAttribute("data-person-id");
    const personField = target.getAttribute("data-person-field");
    if (personId && personField && Array.isArray(state.settings.people)) {
      const person = state.settings.people.find((p) => p.id === personId);
      if (!person) return;
      if (personField === "name") person.name = target.value;
      if (personField === "daily") person.daily = Number(target.value) || 0;
      saveState();
      // update numbers live
      const nums = weekNumbers();
      const planned = plannedCaloriesTotal();
      const remaining = nums.dinnerAllowance - planned;
      document.getElementById("weeklyPoolValue").textContent = formatKcal(nums.pool);
      document.getElementById("bufferValue").textContent = formatKcal(nums.buffer);
      document.getElementById("dinnerAllowanceValue").textContent = formatKcal(nums.dinnerAllowance);
      document.getElementById("plannedCaloriesValue").textContent = `${formatKcal(planned)} / ${formatKcal(nums.dinnerAllowance)}`;
      const pct = nums.dinnerAllowance > 0 ? Math.min(100, Math.max(0, (planned / nums.dinnerAllowance) * 100)) : 0;
      document.getElementById("progressFill").style.width = `${pct}%`;
      const pill = document.getElementById("remainingPill");
      pill.className = remaining >= 0 ? "pill" : "pill danger";
      pill.textContent = remaining >= 0 ? `Remaining ${formatKcal(remaining)}` : `Over by ${formatKcal(Math.abs(remaining))}`;
      document.getElementById("progressTrack").setAttribute("aria-valuenow", String(Math.round(pct)));
      return;
    }
  });

  document.addEventListener("change", (e) => {
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;

    const assignDay = target.getAttribute("data-assign-day");
    if (assignDay && target instanceof HTMLSelectElement) {
      const day = target.value;
      if (!day) return;
      state.plan[day] = { mealId: assignDay, leftovers: false };
      target.value = "";
      saveState();
      renderAll();
      return;
    }

    const leftoversDay = target.getAttribute("data-leftovers");
    if (leftoversDay && target instanceof HTMLInputElement) {
      if (!state.plan[leftoversDay]) return;
      state.plan[leftoversDay].leftovers = target.checked;
      saveState();
      renderAll();
      return;
    }

    const shopCheck = target.getAttribute("data-shop-check");
    if (shopCheck && target instanceof HTMLInputElement) {
      state.shoppingChecks[shopCheck] = target.checked;
      saveState();
    }
  });

  // Ingredient row edits
  document.getElementById("ingredientRows").addEventListener("input", (e) => {
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;
    const idx = Number(target.getAttribute("data-idx"));
    const field = target.getAttribute("data-ing-field");
    if (Number.isNaN(idx) || !field || !ingredientDrafts[idx]) return;
    const val = target.value;
    if (field === "calories") ingredientDrafts[idx].calories = Number(val) || 0;
    else ingredientDrafts[idx][field] = val;
  });
  document.getElementById("ingredientRows").addEventListener("change", (e) => {
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;
    const idx = Number(target.getAttribute("data-idx"));
    const field = target.getAttribute("data-ing-field");
    if (Number.isNaN(idx) || !field || !ingredientDrafts[idx]) return;
    if (field === "inCupboard") ingredientDrafts[idx].inCupboard = target.value === "true";
    if (field === "aisle") ingredientDrafts[idx].aisle = target.value;
  });

  document.getElementById("addIngredientBtn").addEventListener("click", () => {
    ingredientDrafts.push({ name: "", quantity: "", calories: 0, inCupboard: false, aisle: "Produce" });
    renderIngredientRows();
  });

  document.getElementById("mealForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const title = document.getElementById("mealTitleInput").value.trim();
    const cuisine = document.getElementById("mealCuisineInput").value.trim();
    const prepTime = document.getElementById("mealPrepInput").value.trim();
    if (!title || !cuisine || !prepTime) return;
    if (!ingredientDrafts.length) {
      alert("Please add at least one ingredient.");
      return;
    }

    const mealData = {
      id: editingMealId || uid("meal"),
      title,
      cuisine,
      prepTime,
      votes: 0,
      ingredients: ingredientDrafts.map((ing) => ({
        name: String(ing.name || "").trim(),
        quantity: String(ing.quantity || "").trim(),
        calories: Number(ing.calories || 0),
        inCupboard: !!ing.inCupboard,
        aisle: ing.aisle || inferAisle(ing.name)
      }))
    };

    if (editingMealId) {
      const idx = state.meals.findIndex((m) => m.id === editingMealId);
      if (idx >= 0) state.meals[idx] = { ...state.meals[idx], ...mealData, votes: state.meals[idx].votes || 0 };
    } else {
      state.meals.unshift(mealData);
    }

    saveState();
    document.getElementById("mealDialog").close();
    renderAll();
  });

  // Initial render
  renderAll();
})();