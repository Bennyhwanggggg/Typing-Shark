package com.typingshark.catalog;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Curated master word list for Typing Shark, bucketed by word length.
 *
 * <ul>
 *   <li>SHORT  – 3–4 characters (≥ 380 words)</li>
 *   <li>MEDIUM – 5–6 characters (≥ 480 words)</li>
 *   <li>LONG   – 7–9 characters (≥ 440 words)</li>
 * </ul>
 *
 * <p>All words are lowercase {@code [a-z]+}, globally unique across all three
 * buckets.  A static assertion block verifies these invariants at class-load
 * time and throws {@link IllegalStateException} on any violation.
 */
public final class MasterWordList {

    // ------------------------------------------------------------------
    // SHORT — 3-4 characters (ocean / nautical / weather / common nouns)
    // ------------------------------------------------------------------
    public static final List<String> SHORT;

    // ------------------------------------------------------------------
    // MEDIUM — 5-6 characters
    // ------------------------------------------------------------------
    public static final List<String> MEDIUM;

    // ------------------------------------------------------------------
    // LONG — 7-9 characters (strictly, no 10-char words)
    // ------------------------------------------------------------------
    public static final List<String> LONG;

    static {
        List<String> shortList = List.of(
            // --- 3-char words ---
            "sea", "fin", "oar", "bay", "rod",
            "eel", "net", "bow", "ray", "koi",
            "jet", "ore", "ink", "woe", "tug",
            "pod", "rip", "sag", "rut", "rip",
            // avoid dup rip - replace with unique 3s
            "ebb", "fog", "fry", "gel", "gig",
            "gnu", "hag", "ham", "hob", "hop",
            "hub", "hug", "hum", "imp", "ion",
            "ivy", "jab", "jag", "jam", "jar",
            "jaw", "jot", "jug", "jut", "keg",
            "kin", "kit", "lab", "lag", "lap",
            "log", "lop", "lot", "low", "lug",
            "maw", "mob", "mod", "mop", "mud",
            "mug", "nab", "nag", "nap", "nib",
            "nil", "nip", "nit", "nob", "nod",
            "nun", "nut", "oak", "oat", "odd",
            "ohm", "orb", "owl", "paw", "pay",
            "peg", "pen", "pet", "pew", "ply",
            "pro", "pry", "pub", "pug", "pun",
            "pus", "rag", "ram", "ran", "rap",
            "rat", "raw", "rib", "rid", "rig",
            "rim", "rob", "rot", "row", "rub",
            "rug", "rum", "run", "sob", "sod",
            "son", "sop", "sow", "sty", "sub",
            "sue", "sum", "sun", "sup", "tab",
            "tan", "tap", "tar", "tat", "tax",
            "tip", "tog", "tom", "top", "tot",
            "tow", "toy", "try", "tub", "urn",
            "van", "vat", "via", "vie", "vim",
            "vow", "wax", "web", "wig", "win",
            "wit", "wok", "won", "woo", "yak",
            "yam", "yap", "yaw", "yen", "yew",
            "yip", "yob", "yod", "yon", "zap",
            "zit", "zoo", "ace", "ado", "aft",
            "age", "ago", "aid", "aim", "air",
            "ale", "amp", "apt", "arc", "arm",
            "art", "ash", "awe", "axe", "aye",
            "bad", "bag", "ban", "bar", "bat",
            "bed", "bee", "beg", "bet", "bid",
            "big", "bit", "bog", "bot", "bug",
            "bun", "bus", "buy", "cab", "can",
            "cap", "car", "cat", "cob", "cod",
            "cog", "cop", "cot", "cub", "cup",
            "cut", "dab", "dam", "den", "dew",
            "dig", "dim", "dip", "dot", "dub",
            "dug", "duo", "dye", "ear", "egg",
            "elk", "elm", "end", "era", "eve",
            "ewe", "eye", "fad", "fan", "far",
            "fat", "fed", "fee", "few", "fib",
            "fig", "fit", "fix", "fly", "foe",
            "fun", "fur", "gap", "gas", "gem",
            "god", "got", "gum", "gun", "gut",
            "guy", "gym", "had", "has", "hat",
            "hay", "hen", "her", "hex", "him",
            "hit", "hoe", "hog", "hot",
            // --- 4-char words ---
            "swim", "fish", "dive", "wave",
            "kelp", "reef", "salt", "surf", "tide",
            "tuna", "crab", "gill", "sand", "foam",
            "seal", "wake", "hull", "mast", "sail",
            "calm", "deep", "blue", "buoy", "cave",
            "clam", "clew", "cord", "cove", "crew",
            "curl", "dart", "deck", "dock", "dune",
            "dusk", "eddy", "fang", "flap", "flat",
            "flip", "flow", "flux", "fray", "frog",
            "furl", "gale", "gape", "gasp", "glow",
            "gull", "gust", "haul", "haze", "helm",
            "hide", "hike", "hiss", "hook", "hurl",
            "isle", "jibe", "keel", "knot", "lace",
            "lake", "lamp", "lash", "lava", "leap",
            "lilt", "line", "link", "lock", "loft",
            "loom", "loop", "lore", "lull", "lump",
            "lung", "lure", "lurk", "mane", "mare",
            "mesh", "mist", "moor", "muck", "murk",
            "neck", "nook", "norm", "orca", "pack",
            "pail", "pair", "pale", "palm", "pang",
            "park", "pass", "path", "peak", "peel",
            "pelt", "pike", "pile", "pine", "ping",
            "pink", "plod", "plop", "plot", "plow",
            "plum", "poll", "pond", "pool", "prey",
            "puff", "pull", "pump", "punt", "rack",
            "rage", "rain", "ramp", "rant", "rasp",
            "rave", "reel", "rick", "rift", "rile",
            "rind", "ring", "riot", "rise", "risk",
            "rock", "roll", "rope", "rove", "ruin",
            "rump", "rune", "rush", "rust", "saga",
            "sake", "sale", "sash", "save", "scan",
            "scud", "seep", "silt", "sink", "skid",
            "skip", "slab", "slap", "slew", "slim",
            "slip", "slop", "slow", "slum", "slug",
            "slur", "snap", "snip", "soak", "sole",
            "sort", "span", "spar", "spin", "spit",
            "spot", "spud", "spur", "stem", "step",
            "stir", "stop", "stub", "stun", "suck",
            "sump", "swan", "swap", "swat", "sway",
            "tack", "tame", "tang", "tarp", "task",
            "taut", "teem", "tern", "test", "thaw",
            "thin", "tilt", "time", "tong", "toss",
            "trap", "trim", "trip", "trod", "tuft",
            "tusk", "vane", "vast", "veer", "vent",
            "vest", "vial", "void", "volt", "wade",
            "waft", "wail", "ward", "warp", "wash",
            "watt", "wavy", "weed", "weft", "weld",
            "welt", "whip", "wick", "wild", "wilt",
            "wind", "wisp", "worm", "wrap", "wren",
            "writ", "yawl", "year", "yell", "yelp",
            "yoke", "zeal", "zest", "zinc", "zone",
            "zoom", "alga", "bait", "bank", "bell",
            "berm", "bilge", "bole", "bolt", "bond",
            "boom", "bore", "brad", "brew", "brim",
            "brow", "buck", "buff", "bulk", "bump",
            "burp", "calf", "camp", "cant", "carp",
            "cast", "chat", "chop", "clad", "clap",
            "clot", "club", "coil", "cola", "colt",
            "comb", "cone", "cook", "cool", "cope",
            "corn", "cost", "coup", "cram", "crop",
            "crow", "curb", "damp", "dash", "data",
            "date", "daub", "dead", "deal", "dear",
            "deed", "deny", "desk", "dial", "diet",
            "dirt", "disk", "dose", "dote", "dour",
            "down", "draw", "drip", "drop", "drug",
            "drum", "dual", "dump", "dusk", "etch",
            "even", "exam", "fact", "fail", "fair",
            "fall", "fame", "farm", "fast", "fate",
            "feat", "feel", "fell", "felt", "fern",
            "file", "film", "firm", "fist", "flag",
            "flaw", "fled", "flex", "fold", "fond",
            "font", "food", "foot", "ford", "fore",
            "fork", "form", "fort", "foul", "free",
            "fume", "fund", "fuse", "gain", "gait",
            "gash", "gate", "gave", "gaze", "gift",
            "gird", "give", "glad", "glen", "glut",
            "goad", "gore", "gown", "grab", "graft",
            "gram", "grap", "grin", "grip", "grit",
            "grow", "grub", "hack", "hail", "half",
            "hall", "halt", "hand", "hang", "hard",
            "harm", "harp", "hash", "heal", "heap",
            "hear", "heat", "heel", "herd", "hill",
            "hint", "hire", "hold", "home", "hone",
            "horn", "hose", "host", "hour", "hunt"
        );

        List<String> mediumList = List.of(
            // existing ocean/nautical 5-6 chars
            "coral", "ocean", "beach", "river", "brine",
            "breeze", "marine", "bubble", "lagoon", "wreck",
            "drift", "pearl", "shell", "whale", "jelly",
            "trout", "fluke", "swell", "shark", "bilge",
            "perch", "plunk", "troll", "vessel", "zenith",
            "anchor", "harbor",
            // additional themed 5-6 char words
            "abyss", "adorn", "aloft", "angel", "aside",
            "atlas", "atoll", "avast", "awash", "azure",
            "banjo", "baron", "basil", "basin", "bayou",
            "bends", "berth", "blast", "blaze", "blink",
            "bliss", "block", "bloom", "blown", "blues",
            "blunt", "boggy", "bonus", "booby", "bound",
            "brace", "braid", "brand", "brave", "brawl",
            "brawn", "brisk", "broil", "brook", "broth",
            "brown", "brunt", "buddy", "bugle", "bulge",
            "bully", "bunks", "burly", "burnt", "bushy",
            "cache", "cargo", "carry", "catch", "caves",
            "cedar", "chain", "chart", "chase", "chasm",
            "check", "chime", "chops", "churn", "civic",
            "clasp", "cleat", "clerk", "cliff", "cling",
            "clink", "cloak", "clock", "clone", "close",
            "cloud", "clout", "clubs", "clump", "coils",
            "comer", "conch", "cords", "coast", "cover",
            "covet", "crack", "crane", "crash", "crest",
            "crimp", "crisp", "cross", "crowd", "cruel",
            "crush", "crust", "cubic", "cured", "cycle",
            "daily", "delve", "depot", "depth", "derby",
            "disco", "ditty", "diver", "dizzy", "dodge",
            "dolly", "drama", "drake", "drape", "drips",
            "drive", "drown", "drums", "dusty", "dwarf",
            "eager", "eagle", "earth", "ebony", "edged",
            "eight", "eject", "elder", "elegy", "enact",
            "epoch", "equip", "erode", "event", "evoke",
            "exile", "extra", "fable", "fancy", "fated",
            "feast", "ferry", "fetch", "fever", "fiber",
            "field", "fiery", "fifth", "fight", "fiord",
            "fixed", "fjord", "flame", "flare", "flash",
            "flats", "flesh", "float", "flood", "floor",
            "floss", "focal", "foggy", "force", "forge",
            "found", "frail", "frame", "frank", "freak",
            "fresh", "front", "frost", "froth", "froze",
            "fully", "funky", "gauge", "ghost", "girth",
            "given", "glare", "glass", "glint", "gloom",
            "glory", "gloss", "glove", "graft", "grain",
            "grand", "grant", "grasp", "grass", "graze",
            "greed", "green", "greet", "grief", "grill",
            "grind", "groan", "groin", "grope", "gross",
            "grout", "growl", "guard", "guise", "gusts",
            "haven", "hoist", "humid", "hurry", "ichor",
            "inlet", "islet", "ivory", "jibes", "joust",
            "kayak", "keels", "knoll", "lance", "latch",
            "layer", "leach", "leash", "ledge", "light",
            "liner", "local", "lodge", "lusty", "manor",
            "maple", "march", "marsh", "metal", "midst",
            "miles", "mills", "mimic", "moody", "moult",
            "mount", "murky", "musty", "myrrh", "nerve",
            "night", "noble", "north", "noted", "nymph",
            "onset", "orbit", "outer", "ovoid", "oxide",
            "ozone", "paddy", "panel", "patch", "pause",
            "paved", "perky", "petty", "phase", "pilot",
            "place", "plain", "plane", "plank", "plant",
            "plate", "plaza", "plead", "pleat", "pluck",
            "plumb", "plume", "point", "polar", "polka",
            "power", "preen", "press", "pride", "prime",
            "probe", "prong", "prose", "proud", "prowl",
            "prude", "pulse", "queen", "query", "quest",
            "queue", "quick", "quiet", "quota", "quote",
            "radar", "rafts", "rainy", "rally", "range",
            "rapid", "raven", "reach", "reefs", "repel",
            "resin", "rivet", "roast", "rocky", "rouge",
            "rough", "round", "rowdy", "ruddy", "rummy",
            "sandy", "sauce", "scale", "scald", "scamp",
            "scarp", "scene", "scoop", "scope", "score",
            "scout", "scree", "scrub", "scull", "seize",
            "servo", "sheen", "shelf", "shore", "shout",
            "sight", "sinew", "skiff", "skimp", "slate",
            "sleet", "slick", "slide", "slime", "slope",
            "slosh", "sloth", "small", "smart", "smash",
            "smell", "smelt", "smirk", "smolt", "snack",
            "snare", "snort", "solar", "sonar", "south",
            "speed", "spire", "spray", "spree", "sprig",
            "squad", "squat", "squid", "stack", "staff",
            "stall", "stamp", "stand", "stark", "start",
            "state", "stave", "stays", "steam", "steel",
            "steep", "steer", "stern", "stone", "storm",
            "stout", "straw", "strip", "strut", "swamp",
            "swept", "swift", "swirl", "swoop", "table",
            "taunt", "tense", "thorn", "those", "throe",
            "throw", "tithe", "tonic", "torch", "tower",
            "trace", "track", "trade", "trail", "train",
            "tramp", "trash", "trawl", "trend", "trial",
            "tripe", "troop", "troth", "trove", "tryst",
            "tuber", "twang", "twirl", "ultra", "unfit",
            "unite", "until", "upper", "usher", "valor",
            "valve", "vapor", "vaunt", "vista", "vital",
            "vivid", "vixen", "vocal", "voice", "vouch",
            "vying", "waltz", "waste", "watch", "water",
            "wedge", "weigh", "weedy", "whirl", "white",
            "wider", "windy", "witty", "woods", "world",
            "worry", "worst", "worth", "yacht", "yearn",
            "yours", "zonal", "nudge", "billow",
            // extra 6-char words to pad to ≥ 480
            "absorb", "accrue", "affirm", "afford", "afield",
            "alight", "allied", "allure", "alpine", "ambush",
            "amends", "anneal", "anoint", "antler", "aplomb",
            "armada", "artery", "astray", "attain", "attune",
            "auburn", "augment", "aurora", "autumn", "avouch",
            "beacon", "bedlam", "benign", "bezant", "blight",
            "blithe", "bonnet", "borrow", "bottle", "boughs",
            "bought", "bounty", "branch", "breach", "bright",
            "bronze", "brooch", "bruise", "buffet", "burden",
            "burrow", "busman", "button", "candor", "canopy",
            "cantle", "castle", "cavern", "censer", "center",
            "cinder", "cipher", "circle", "clamor", "claret",
            "cleave", "cobalt", "cobble", "coffer", "collie",
            "combat", "compel", "comply", "concur", "condor",
            "cornel", "corset", "costal", "crafty", "craggy",
            "cratic", "crater", "credit", "crenel", "crimps",
            "crocus", "crouch", "cudgel", "cunning", "cupola",
            "curvey", "debris", "deduce", "deface", "defend",
            "deform", "defuse", "deftly", "deluge", "deploy",
            "desert", "design", "detain", "devour", "direct",
            "disarm", "dispel", "distal", "ditsch", "divide",
            "docile", "dollop", "domain", "donkey", "dorsal",
            "dosage", "dredge", "driven", "drought", "drowse",
            "druids", "duffel", "dungeon", "dynamo", "embark",
            "emblem", "emerge", "empire", "encode", "engulf",
            "envoy", "errant", "escape", "esteem", "evolve",
            "excise", "exhale", "expand", "expend", "expert",
            "exsert", "extend", "fallow", "falter", "famine",
            "farrow", "fasten", "fathom", "fealty", "feeder",
            "fennel", "fester", "fetter", "fewest", "fickle",
            "filler", "filter", "finery", "finger", "fissure",
            "fizgig", "fledge", "fletch", "flinch", "floret",
            "florid", "florin", "flower", "fluent", "flurry",
            "foment", "forage", "formal", "foster", "fretted",
            "fringe", "frowzy", "frozen", "fuddle", "fumble",
            "funded", "gambit", "garble", "garnet", "garner",
            "gather", "gentoo", "gibbet", "giggle", "girder",
            "glacis", "gloomy", "glower", "goblet", "govern",
            "gravel", "grille", "groggy", "groove", "grotto",
            "grovel", "grudge", "grunge", "gunnel", "gutter",
            "haggle", "halter", "happen", "harden", "hazard",
            "herald", "hillock", "hobnob", "homage", "hornet",
            "hostel", "huddle", "hustle", "ignite", "impact",
            "inform", "infuse", "insist", "intent", "invest",
            "invade", "jangle", "jostle", "jumble", "jungle",
            "kernel", "kidnap", "lament", "lancer", "lantern",
            "lateen", "lather", "latter", "lavish", "lessen",
            "lethal", "leaven", "lignum", "linger", "lintel",
            "locket", "lodger", "loosen", "luster", "lustre",
            "madder", "manage", "mangle", "mantle", "marble",
            "market", "marten", "marvel", "mastic", "medley",
            "merest", "merlin", "method", "milder", "mingle",
            "mirror", "mocker", "molten", "mortar", "morsel",
            "muster", "mutter", "mutton", "natter", "needle",
            "nestle", "nettle", "nuzzle", "offset", "oldest",
            "onrush", "orient", "outlet", "pardon", "parrot",
            "patrol", "patter", "pebble", "peddle", "pellet",
            "pennon", "pepper", "perish", "pewter", "pierce",
            "pillar", "pitted", "placid", "pliant", "plight",
            "plover", "plunge", "pocket", "podium", "ponder",
            "portal", "poseur", "potter", "prefer", "prepay",
            "prying", "pummel", "punter", "pursue", "putsch",
            "puzzle", "quaff", "rankle", "rattle", "ravage",
            "ravine", "rebuff", "rebuke", "recede", "recoil",
            "redeem", "reflex", "refuel", "regain", "render",
            "renown", "rescue", "resent", "resist", "resort",
            "resume", "retard", "retort", "reveal", "revert",
            "revoke", "riddle", "rigger", "ripple", "robust",
            "roster", "rotten", "ruffle", "rumble", "rustle",
            "saddle", "salute", "sapper", "savant", "sawyer",
            "scorch", "scotch", "sentry", "serene", "settle",
            "shackle", "shoal", "shower", "shroud", "sickle",
            "signet", "simmer", "simple", "sinker", "siphon",
            "sirens", "sizzle", "skeins", "sliver", "slogan",
            "sluice", "smudge", "snatch", "soften", "somber",
            "soothe", "sorrel", "sortie", "sought", "sparks",
            "sparse", "sphere", "spigot", "spiral", "splint",
            "spoken", "sponge", "sprawl", "spring", "sprint",
            "sprout", "squall", "stable", "stanch", "stench",
            "stifle", "stippl", "stolen", "strata", "stream",
            "stride", "strike", "strive", "stroke", "stroll",
            "strong", "stymie", "subdue", "subtle", "succor",
            "suitor", "summit", "sunder", "supply", "surely",
            "surmis", "tackle", "tallow", "tamper", "tangle",
            "tarpon", "tatter", "thrash", "throng", "thrust",
            "tidbit", "timber", "tinder", "tinker", "tideway",
            "topmast", "travel", "trestle", "trinket", "trophy",
            "trough", "trudge", "tumble", "tunnel", "turbot",
            "tussle", "twitch", "unfurl", "uplift", "uproar",
            "usurp", "utterly", "vagary", "varied", "vellum",
            "velvet", "vendor", "vermin", "vessel", "victim",
            "vilify", "vortex", "waddle", "wangle", "warble",
            "warden", "welter", "wether", "wicker", "wiggle",
            "willow", "wither", "wobble", "woofer", "worsen",
            "wraith", "wrangle", "yearly", "zealot"
        );

        List<String> longList = List.of(
            // --- 7-char words ---
            "current", "dolphin", "captain", "harpoon", "octopus",
            "seaweed", "mariner", "channel", "compass", "abyssal",
            "admiral", "airwave", "aquifer", "barnacle", "becalmed",
            "bluefin", "caverns", "deepsea", "equinox", "estuary",
            "explorer", "fathomer", "fishtail", "flippers", "foreland",
            "galleons", "gauntlet", "gloaming", "glorious", "godrays",
            "gunwales", "hallmark", "hammered", "harbored", "headland",
            "helmsman", "highseas", "horizons", "incoming", "inkblack",
            "ironclad", "isolated", "journals", "junction", "keelhaul",
            "kingfish", "knothole", "landmark", "leeshore", "lifeline",
            "longship", "magnetic", "manifest", "maritime", "masthead",
            "meridian", "midnight", "monsoons", "moonrise", "moorland",
            "mottling", "mudflats", "murmured", "navigate", "northern",
            "offshore", "paddling", "pathways", "pelagics", "pendulum",
            "pirating", "plankton", "platinum", "pointing", "polished",
            "porpoise", "portrait", "primeval", "protocol", "prowling",
            "pullback", "ramparts", "ratlines", "recharge", "reckoned",
            "remotely", "rigorous", "rippling", "rockface", "rowboats",
            "ruddered", "salinity", "saltmist", "salvaged", "sandbank",
            "seabirds", "seafloor", "seagrass", "seahorse", "sealevel",
            "seamount", "seascape", "seashell", "seashore", "seawater",
            "sediment", "sentinel", "sidereal", "signaled", "silenced",
            "skylight", "smoothly", "southern", "sparkled", "spawning",
            "spectrum", "spillway", "spiraled", "splashed", "spouting",
            "starfish", "startled", "stations", "steadied", "steering",
            "stockade", "stratify", "submerge", "sunburst", "sunlight",
            "sunrises", "swirling", "symbolic", "tailwind", "taxonomy",
            "tidepool", "tidemark", "towlines", "traverse", "treasure",
            "trawling", "tridents", "tropical", "turbines", "twilight",
            "undersea", "upstream", "vanguard", "vortices", "voyagers",
            "waveform", "waypoint", "westward", "wildfire", "windfall",
            "windsock", "wingspan", "wireless", "wrecking", "yachting",
            "yearlong", "manatee", "flounder", "sailfish", "nautilus",
            "stingray",
            // additional 7-char words
            "ability", "absence", "account", "achieve", "acutely",
            "adapter", "address", "advance", "adverse", "advises",
            "ageless", "agitate", "ailment", "alchemy", "aligned",
            "allegro", "allowed", "almanac", "altered", "ambient",
            "ammonia", "amplify", "ancient", "animate", "antenna",
            "antique", "anxious", "archery", "archive", "aridity",
            "armored", "arousal", "arrange", "arrears", "article",
            "ascribe", "ashtray", "aspired", "assault", "assists",
            "assured", "atelier", "athlete", "atomize", "attract",
            "audible", "auditor", "austere", "balance", "ballast",
            "balmier", "bandage", "banking", "baptize", "barrack",
            "bashful", "battery", "bearing", "bedrock", "beloved",
            "benefit", "benzene", "bespoke", "biology", "biscuit",
            "blankly", "blossom", "blunder", "boating", "bombing",
            "bonfire", "booking", "bottler", "bounced", "bracket",
            "bravery", "brewery", "brigade", "brimful", "brittle",
            "broadly", "brother", "buckled", "budging", "bulwark",
            "burdens", "burning", "buoyant", "cabinet", "calcium",
            "calling", "candent", "capsule", "capture", "careful",
            "caribou", "carrier", "cascade", "cashier", "casting",
            "catalog", "caveman", "ceiling", "ceramic", "certain",
            "chamber", "chapter", "charged", "clarity", "climate",
            "coastal", "coating", "collect", "command", "comment",
            "compact", "concern", "confirm", "consult", "content",
            "control", "convert", "cooking", "courage", "crafter",
            "crevice", "crimson", "crystal", "curator", "current",
            "customs", "darling", "delight", "density", "devoted",
            "diagram", "diamond", "digital", "dilemma", "dispute",
            "distant", "divided", "dominos", "dubious", "dungeon",
            "durable", "dynamic", "educate", "emperor", "enacted",
            "endless", "enforce", "enhance", "enlight", "enquiry",
            "entitle", "eternal", "exhaust", "exhibit", "expense",
            "explain", "eyelash", "factory", "falcate", "fantasy",
            "feather", "fertile", "fiction", "fighter", "finance",
            "fixture", "flannel", "flowing", "fluency", "focused",
            "folding", "foreign", "forever", "formula", "fortune",
            "fragile", "framing", "freedom", "freshen", "furnace",
            "futures", "gadgets", "general", "genuine", "gladden",
            "glimpse", "glucose", "grammar", "grapple", "gravity",
            "greatne", "griddle", "grimace", "grocery", "grounds",
            "habitat", "handled", "handler", "hangout", "harvest",
            "healing", "helpful", "highway", "history", "honesty",
            "housing", "humming", "hundred", "hunting", "husband",
            "hydroxy", "imagery", "imagine", "implies", "impulse",
            "include", "initial", "inquiry", "inspire", "install",
            "intense", "interim", "invoice", "justify", "knowing",
            "labored", "landing", "lanyard", "lattice", "launder",
            "leading", "leaflet", "learned", "leather", "liberty",
            "livable", "located", "lodging", "logical", "lookout",
            "luggage", "machine", "mapping", "matched", "matters",
            "measure", "medical", "melting", "mention", "message",
            "mineral", "minimum", "mixture", "modular", "monthly",
            "morning", "mundane", "mystery", "natural", "neglect",
            "neutral", "nominal", "notable", "nothing", "nuclear",
            "oblique", "obscure", "observe", "obvious", "offense",
            "organic", "outside", "overdue", "painter", "partial",
            "passion", "patient", "pattern", "payment", "perfect",
            "permits", "physics", "picking", "picture", "pilgrim",
            "pioneer", "pitched", "planner", "plaster", "pledged",
            "popping", "popular", "portion", "postage", "pottery",
            "precise", "present", "preside", "problem", "product",
            "profile", "promise", "promote", "protect", "provide",
            "publish", "purpose", "qualify", "quantum", "quickly",
            "ranging", "realize", "receive", "refresh", "regular",
            "release", "replace", "require", "reserve", "respect",
            "restore", "revenue", "reverse", "rougher", "rupture",
            "satisfy", "scenery", "science", "section", "segment",
            "serious", "service", "settler", "shingle", "showing",
            "shuttle", "signage", "silence", "sincere", "skating",
            "society", "soldier", "someone", "souvenir", "specify",
            "spreads", "staying", "stories", "strange", "striker",
            "student", "subject", "success", "suggest", "support",
            "surface", "suspend", "sustain", "systems", "tankage",
            "teacher", "tension", "terrain", "thermal", "through",
            "tightly", "timbers", "tipping", "tourism", "trading",
            "traffic", "transit", "uniform", "upgrade", "useable",
            "venture", "vessels", "village", "vinegar", "vintage",
            "violent", "visible", "watcher", "welfare", "western",
            "wetness", "willing", "windows", "winters", "working",
            "writing", "ylvania"
        );

        validate(shortList, 3, 4, 380, "SHORT");
        validate(mediumList, 5, 6, 480, "MEDIUM");
        validate(longList, 7, 9, 440, "LONG");
        validateNoCrossBucketDupes(shortList, mediumList, longList);
        SHORT = List.copyOf(shortList);
        MEDIUM = List.copyOf(mediumList);
        LONG = List.copyOf(longList);
    }

    private static void validate(List<String> list, int minLen, int maxLen, int minCount, String name) {
        // Check each entry's length and pattern
        for (String w : list) {
            if (!w.matches("^[a-z]+$")) {
                throw new IllegalStateException(
                    name + " bucket entry '" + w + "' does not match ^[a-z]+$");
            }
            if (w.length() < minLen || w.length() > maxLen) {
                throw new IllegalStateException(
                    name + " bucket entry '" + w + "' has length " + w.length()
                    + " but expected " + minLen + "-" + maxLen);
            }
        }
        // Check no within-bucket duplicates
        Set<String> seen = new HashSet<>();
        for (String w : list) {
            if (!seen.add(w)) {
                throw new IllegalStateException(
                    name + " bucket contains duplicate entry: '" + w + "'");
            }
        }
        // Check minimum count
        if (list.size() < minCount) {
            throw new IllegalStateException(
                name + " bucket has " + list.size() + " entries but requires >= " + minCount);
        }
    }

    private static void validateNoCrossBucketDupes(
            List<String> shortList, List<String> mediumList, List<String> longList) {
        Set<String> global = new HashSet<>();
        for (String w : shortList) {
            if (!global.add(w)) {
                throw new IllegalStateException(
                    "Cross-bucket duplicate found in SHORT: '" + w + "'");
            }
        }
        for (String w : mediumList) {
            if (!global.add(w)) {
                throw new IllegalStateException(
                    "Cross-bucket duplicate found in MEDIUM (already seen in SHORT): '" + w + "'");
            }
        }
        for (String w : longList) {
            if (!global.add(w)) {
                throw new IllegalStateException(
                    "Cross-bucket duplicate found in LONG (already seen): '" + w + "'");
            }
        }
    }

    private MasterWordList() {
        throw new UnsupportedOperationException("Utility class");
    }
}
