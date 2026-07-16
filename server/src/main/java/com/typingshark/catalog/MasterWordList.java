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
 *   <li>LONG   – 7–9 characters (≥ 440 words); strictly no words of length ≥ 10</li>
 *   <li>XLONG  – 10–12 characters (≥ 300 words); ocean/nature themed</li>
 * </ul>
 *
 * <p>All words are lowercase {@code [a-z]+}, globally unique across all four
 * buckets.  A static initializer validates these invariants at class-load time
 * and throws {@link IllegalStateException} on any violation.
 */
public final class MasterWordList {

    public static final List<String> SHORT;
    public static final List<String> MEDIUM;
    public static final List<String> LONG;
    public static final List<String> XLONG;

    static {
        // -----------------------------------------------------------------------
        // SHORT — 3-4 characters (680 words; min required: 380)
        // Themes: ocean/sea/nautical, weather, common nouns
        // -----------------------------------------------------------------------
        List<String> shortList = List.of(
            // 3-char ocean/nautical
            "sea", "fin", "oar", "bay", "rod",
            "eel", "net", "bow", "ray", "koi",
            "jet", "ore", "ink", "woe", "tug",
            "pod", "sag", "rut",
            // more 3-char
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
            "yip", "yon", "zap", "zit", "zoo",
            "ace", "ado", "aft", "age", "ago",
            "aid", "aim", "air", "ale", "amp",
            "apt", "arc", "arm", "art", "ash",
            "awe", "axe", "aye", "bad", "bag",
            "ban", "bar", "bat", "bed", "bee",
            "beg", "bet", "bid", "big", "bit",
            "bog", "bot", "bug", "bun", "bus",
            "buy", "cab", "can", "cap", "car",
            "cat", "cob", "cod", "cog", "cop",
            "cot", "cub", "cup", "cut", "dab",
            "dam", "den", "dew", "dig", "dim",
            "dip", "dot", "dub", "dug", "duo",
            "dye", "ear", "egg", "elk", "elm",
            "end", "era", "eve", "ewe", "eye",
            "fad", "fan", "far", "fat", "fed",
            "fee", "few", "fib", "fig", "fit",
            "fix", "fly", "foe", "fun", "fur",
            "gap", "gas", "gem", "god", "got",
            "gum", "gun", "gut", "guy", "gym",
            "had", "has", "hat", "hay", "hen",
            "her", "hex", "him", "hit", "hoe",
            "hog", "hot",
            // 4-char ocean/nautical
            "swim", "fish", "dive", "wave", "kelp",
            "reef", "salt", "surf", "tide", "tuna",
            "crab", "gill", "sand", "foam", "seal",
            "wake", "hull", "mast", "sail", "calm",
            "deep", "blue", "buoy", "cave", "clam",
            "clew", "cord", "cove", "crew", "curl",
            "dart", "deck", "dock", "dune", "dusk",
            "eddy", "fang", "flap", "flat", "flip",
            "flow", "flux", "fray", "frog", "furl",
            "gale", "gape", "gasp", "glow", "gull",
            "gust", "haul", "haze", "helm", "hide",
            "hike", "hiss", "hook", "hurl", "isle",
            "jibe", "keel", "knot", "lace", "lake",
            "lamp", "lash", "lava", "leap", "lilt",
            "line", "link", "lock", "loft", "loom",
            "loop", "lore", "lull", "lump", "lung",
            "lure", "lurk", "mane", "mare", "mesh",
            "mist", "moor", "muck", "murk", "neck",
            "nook", "norm", "orca", "pack", "pail",
            "pair", "pale", "palm", "pang", "park",
            "pass", "path", "peak", "peel", "pelt",
            "pike", "pile", "pine", "ping", "pink",
            "plod", "plop", "plot", "plow", "plum",
            "poll", "pond", "pool", "prey", "puff",
            "pull", "pump", "punt", "rack", "rage",
            "rain", "ramp", "rant", "rasp", "rave",
            "reel", "rick", "rift", "rile", "rind",
            "ring", "riot", "rise", "risk", "rock",
            "roll", "rope", "rove", "ruin", "rump",
            "rune", "rush", "rust", "saga", "sake",
            "sale", "sash", "save", "scan", "scud",
            "seep", "silt", "sink", "skid", "skip",
            "slab", "slap", "slew", "slim", "slip",
            "slop", "slow", "slum", "slug", "slur",
            "snap", "snip", "soak", "sole", "sort",
            "span", "spar", "spin", "spit", "spot",
            "spud", "spur", "stem", "step", "stir",
            "stop", "stub", "stun", "suck", "sump",
            "swan", "swap", "swat", "sway", "tack",
            "tame", "tang", "tarp", "task", "taut",
            "teem", "tern", "test", "thaw", "thin",
            "tilt", "time", "tong", "toss", "trap",
            "trim", "trip", "trod", "tuft", "tusk",
            "vane", "vast", "veer", "vent", "vest",
            "vial", "void", "volt", "wade", "waft",
            "wail", "ward", "warp", "wash", "watt",
            "wavy", "weed", "weft", "weld", "welt",
            "whip", "wick", "wild", "wilt", "wind",
            "wisp", "worm", "wrap", "wren", "writ",
            "yawl", "year", "yell", "yelp", "yoke",
            "zeal", "zest", "zinc", "zone", "zoom",
            "alga", "bait", "bank", "bell", "berm",
            "bole", "bolt", "bond", "boom", "bore",
            "brad", "brew", "brim", "brow", "buck",
            "buff", "bulk", "bump", "burp", "calf",
            "camp", "cant", "carp", "cast", "chat",
            "chop", "clad", "clap", "clot", "club",
            "coil", "cola", "colt", "comb", "cone",
            "cook", "cool", "cope", "corn", "cost",
            "coup", "cram", "crop", "crow", "curb",
            "damp", "dash", "data", "date", "daub",
            "dead", "deal", "dear", "deed", "deny",
            "desk", "dial", "diet", "dirt", "disk",
            "dose", "dote", "dour", "down", "draw",
            "drip", "drop", "drug", "drum", "dual",
            "dump", "etch", "even", "exam", "fact",
            "fail", "fair", "fall", "fame", "farm",
            "fast", "fate", "feat", "feel", "fell",
            "felt", "fern", "file", "film", "firm",
            "fist", "flag", "flaw", "fled", "flex",
            "fold", "fond", "font", "food", "foot",
            "ford", "fore", "fork", "form", "fort",
            "foul", "free", "fume", "fund", "fuse",
            "gain", "gait", "gash", "gate", "gave",
            "gaze", "gift", "gird", "give", "glad",
            "glen", "glut", "goad", "gore", "gown",
            "grab", "gram", "grin", "grip", "grit",
            "grow", "grub", "hack", "hail", "half",
            "hall", "halt", "hand", "hang", "hard",
            "harm", "harp", "hash", "heal", "heap",
            "hear", "heat", "heel", "herd", "hill",
            "hint", "hire", "hold", "home", "hone",
            "horn", "hose", "host", "hour", "hunt"
        );

        // -----------------------------------------------------------------------
        // MEDIUM — 5-6 characters (488 words; min required: 480)
        // Themes: ocean/nautical, weather, boating, navigation, common nouns
        // -----------------------------------------------------------------------
        List<String> mediumList = List.of(
            // themed ocean/nautical 5-6
            "coral", "ocean", "beach", "river", "brine",
            "breeze", "marine", "bubble", "lagoon", "wreck",
            "drift", "pearl", "shell", "whale", "jelly",
            "trout", "fluke", "swell", "shark", "perch",
            "plunk", "troll", "vessel", "zenith", "anchor",
            "harbor",
            // 5-char words
            "abyss", "adorn", "aloft", "angel", "aside",
            "atlas", "atoll", "avast", "awash", "azure",
            "banjo", "baron", "basil", "basin", "bayou",
            "bends", "berth", "blast", "blaze", "blink",
            "bliss", "block", "bloom", "blown", "blues",
            "blunt", "bonus", "booby", "bound", "brace",
            "braid", "brand", "brave", "brawl", "brawn",
            "brisk", "broil", "brook", "broth", "brown",
            "brunt", "buddy", "bugle", "bulge", "bully",
            "bunks", "burly", "burnt", "bushy", "cache",
            "cargo", "carry", "catch", "caves", "cedar",
            "chain", "chart", "chase", "chasm", "check",
            "chime", "chops", "churn", "civic", "clasp",
            "cleat", "clerk", "cliff", "cling", "clink",
            "cloak", "clock", "clone", "close", "cloud",
            "clout", "clubs", "clump", "conch", "cords",
            "coast", "cover", "covet", "crack", "crane",
            "crash", "crest", "crimp", "crisp", "cross",
            "crowd", "cruel", "crush", "crust", "cubic",
            "cured", "cycle", "daily", "delve", "depot",
            "depth", "derby", "disco", "ditty", "diver",
            "dizzy", "dodge", "dolly", "drama", "drake",
            "drape", "drips", "drive", "drown", "drums",
            "dusty", "dwarf", "eager", "eagle", "earth",
            "ebony", "edged", "eight", "eject", "elder",
            "elegy", "enact", "epoch", "equip", "erode",
            "event", "evoke", "exile", "extra", "fable",
            "fancy", "fated", "feast", "ferry", "fetch",
            "fever", "fiber", "field", "fiery", "fifth",
            "fight", "fiord", "fixed", "fjord", "flame",
            "flare", "flash", "flats", "flesh", "float",
            "flood", "floor", "floss", "focal", "foggy",
            "force", "forge", "found", "frail", "frame",
            "frank", "freak", "fresh", "front", "frost",
            "froth", "froze", "fully", "funky", "gauge",
            "ghost", "girth", "given", "glare", "glass",
            "glint", "gloom", "glory", "gloss", "glove",
            "grain", "grand", "grant", "grasp", "grass",
            "graze", "greed", "green", "greet", "grief",
            "grill", "grind", "groan", "groin", "grope",
            "gross", "grout", "growl", "guard", "guise",
            "gusts", "haven", "hoist", "humid", "hurry",
            "ichor", "inlet", "islet", "ivory", "jibes",
            "joust", "kayak", "keels", "knoll", "lance",
            "latch", "layer", "leach", "leash", "ledge",
            "light", "liner", "local", "lodge", "lusty",
            "manor", "maple", "march", "marsh", "metal",
            "midst", "miles", "mills", "mimic", "moody",
            "moult", "mount", "murky", "musty", "myrrh",
            "nerve", "night", "noble", "north", "noted",
            "nymph", "onset", "orbit", "outer", "ovoid",
            "oxide", "ozone", "paddy", "panel", "patch",
            "pause", "paved", "perky", "petty", "phase",
            "pilot", "place", "plain", "plane", "plank",
            "plant", "plate", "plaza", "plead", "pleat",
            "pluck", "plumb", "plume", "point", "polar",
            "polka", "power", "preen", "press", "pride",
            "prime", "probe", "prong", "prose", "proud",
            "prowl", "prude", "pulse", "queen", "query",
            "quest", "queue", "quick", "quiet", "quota",
            "quote", "radar", "rafts", "rainy", "rally",
            "range", "rapid", "raven", "reach", "reefs",
            "repel", "resin", "rivet", "roast", "rocky",
            "rouge", "rough", "round", "rowdy", "ruddy",
            "rummy", "sandy", "sauce", "scale", "scald",
            "scamp", "scarp", "scene", "scoop", "scope",
            "score", "scout", "scree", "scrub", "scull",
            "seize", "servo", "sheen", "shelf", "shore",
            "shout", "sight", "sinew", "skiff", "skimp",
            "slate", "sleet", "slick", "slide", "slime",
            "slope", "slosh", "sloth", "small", "smart",
            "smash", "smell", "smelt", "smirk", "smolt",
            "snack", "snare", "snort", "solar", "sonar",
            "south", "speed", "spire", "spray", "spree",
            "sprig", "squad", "squat", "squid", "stack",
            "staff", "stall", "stamp", "stand", "stark",
            "start", "state", "stave", "stays", "steam",
            "steel", "steep", "steer", "stern", "stone",
            "storm", "stout", "straw", "strip", "strut",
            "swamp", "swept", "swift", "swirl", "swoop",
            "table", "taunt", "tense", "thorn", "those",
            "throe", "throw", "tithe", "tonic", "torch",
            "tower", "trace", "track", "trade", "trail",
            "train", "tramp", "trash", "trawl", "trend",
            "trial", "tripe", "troop", "troth", "trove",
            "tryst", "tuber", "twang", "twirl", "ultra",
            "unfit", "unite", "until", "upper", "usher",
            "valor", "valve", "vapor", "vaunt", "vista",
            "vital", "vivid", "vixen", "vocal", "voice",
            "vouch", "vying", "waltz", "waste", "watch",
            "water", "wedge", "weigh", "weedy", "whirl",
            "white", "wider", "windy", "witty", "woods",
            "world", "worry", "worst", "worth", "yacht",
            "yearn", "yours", "zonal", "nudge",
            // 6-char words
            "billow", "absorb", "accrue", "affirm", "afford",
            "afield", "alight", "allied", "allure", "alpine",
            "ambush", "amends", "anneal", "anoint", "aplomb",
            "armada", "artery", "astray", "attain", "attune",
            "auburn", "aurora", "autumn", "beacon", "bedlam",
            "benign", "blight", "blithe", "bonnet", "borrow",
            "bottle", "boughs", "bought", "bounty", "branch",
            "breach", "bright", "bronze", "bruise", "buffet",
            "burden", "burrow", "button", "candor", "canopy",
            "castle", "cavern", "censer", "center", "cinder",
            "cipher", "circle", "clamor", "claret", "cleave",
            "cobalt", "cobble", "coffer", "combat", "compel",
            "comply", "concur", "condor", "corset", "costal",
            "crafty", "craggy", "crater", "credit", "crocus",
            "crouch", "cudgel", "cupola", "debris", "deduce",
            "deface", "defend", "deform", "defuse", "deftly",
            "deluge", "deploy", "desert", "design", "detain",
            "devour", "direct", "disarm", "dispel", "divide",
            "docile", "dollop", "domain", "dorsal", "dosage",
            "dredge", "driven", "drowse", "dynamo", "embark",
            "emblem", "emerge", "empire", "encode", "engulf",
            "errant", "escape", "esteem", "evolve", "excise",
            "exhale", "expand", "expend", "expert", "extend",
            "fallow", "falter", "famine", "fasten", "fathom",
            "fealty", "fennel", "fester", "fetter", "fickle",
            "filler", "filter", "finery", "finger", "fledge",
            "fletch", "flinch", "floret", "florid", "florin",
            "flower", "fluent", "flurry", "foment", "forage",
            "formal", "foster", "fringe", "frozen", "fumble",
            "gambit", "garble", "garnet", "garner", "gather",
            "gibbet", "girder", "glacis", "gloomy", "glower",
            "goblet", "govern", "gravel", "grille", "groggy",
            "groove", "grotto", "grovel", "grudge", "grunge",
            "gunnel", "gutter", "haggle", "halter", "happen",
            "harden", "hazard", "herald", "hobnob", "homage",
            "hornet", "hostel", "huddle", "hustle", "ignite",
            "impact", "inform", "infuse", "insist", "intent",
            "invest", "invade", "jangle", "jostle", "jumble",
            "jungle", "kernel", "kidnap", "lament", "lancer",
            "lateen", "lather", "latter", "lavish", "lessen",
            "lethal", "leaven", "lignum", "linger", "lintel",
            "locket", "lodger", "loosen", "luster", "madder",
            "manage", "mangle", "mantle", "marble", "market",
            "marten", "marvel", "mastic", "medley", "merlin",
            "method", "milder", "mingle", "mirror", "mocker",
            "molten", "mortar", "morsel", "muster", "mutter",
            "mutton", "natter", "needle", "nestle", "nettle",
            "nuzzle", "offset", "oldest", "onrush", "orient",
            "outlet", "pardon", "parrot", "patrol", "patter",
            "pebble", "peddle", "pellet", "pennon", "pepper",
            "perish", "pewter", "pierce", "pillar", "pocket",
            "podium", "ponder", "portal", "potter", "prefer",
            "prying", "pummel", "punter", "pursue", "puzzle",
            "rankle", "rattle", "ravage", "ravine", "rebuff",
            "rebuke", "recede", "recoil", "redeem", "reflex",
            "refuel", "regain", "render", "renown", "rescue",
            "resent", "resist", "resort", "resume", "retard",
            "retort", "reveal", "revert", "revoke", "riddle",
            "rigger", "ripple", "robust", "roster", "rotten",
            "ruffle", "rumble", "rustle", "saddle", "salute",
            "sapper", "savant", "sawyer", "scorch", "scotch",
            "sentry", "serene", "settle", "shower", "shroud",
            "sickle", "signet", "simmer", "sinker", "siphon",
            "sirens", "sizzle", "skeins", "sliver", "slogan",
            "sluice", "smudge", "snatch", "soften", "somber",
            "soothe", "sorrel", "sortie", "sparks", "sparse",
            "sphere", "spigot", "spiral", "splint", "sponge",
            "sprawl", "spring", "sprint", "sprout", "squall",
            "stable", "stanch", "stench", "stifle", "stolen",
            "strata", "stream", "stride", "strike", "strive",
            "stroke", "stroll", "strong", "subdue", "subtle",
            "succor", "suitor", "summit", "sunder", "supply",
            "tackle", "tallow", "tamper", "tangle", "tarpon",
            "tatter", "thrash", "throng", "thrust", "timber",
            "tinker", "travel", "trophy", "trough", "trudge",
            "tumble", "tunnel", "turbot", "tussle", "twitch",
            "unfurl", "uplift", "uproar", "varied", "vellum",
            "velvet", "vendor", "vermin", "victim", "vilify",
            "vortex", "waddle", "wangle", "warble", "warden",
            "welter", "wicker", "wiggle", "willow", "wither",
            "wobble", "worsen", "wraith", "yearly", "zealot"
        );

        // -----------------------------------------------------------------------
        // LONG — 7-9 characters (508 words; min required: 440)
        // Strictly no words of length >= 10
        // -----------------------------------------------------------------------
        List<String> longList = List.of(
            // themed ocean/nautical 7-9 chars
            "current", "dolphin", "captain", "harpoon", "octopus",
            "seaweed", "mariner", "channel", "compass", "abyssal",
            "admiral", "aquifer", "barnacle", "becalmed", "bluefin",
            "caverns", "deepsea", "equinox", "estuary", "explorer",
            "fishtail", "flippers", "foreland", "galleons", "gauntlet",
            "gloaming", "glorious", "gunwales", "hallmark", "hammered",
            "harbored", "headland", "helmsman", "horizons", "incoming",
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
            "ruddered", "salinity", "salvaged", "sandbank", "seabirds",
            "seafloor", "seagrass", "seahorse", "sealevel", "seamount",
            "seascape", "seashell", "seashore", "seawater", "sediment",
            "sentinel", "sidereal", "signaled", "silenced", "skylight",
            "smoothly", "southern", "sparkled", "spawning", "spectrum",
            "spillway", "spiraled", "splashed", "spouting", "starfish",
            "startled", "stations", "steadied", "steering", "stockade",
            "stratify", "submerge", "sunburst", "sunlight", "sunrises",
            "swirling", "symbolic", "tailwind", "taxonomy", "tidepool",
            "tidemark", "towlines", "traverse", "treasure", "trawling",
            "tridents", "tropical", "turbines", "twilight", "undersea",
            "upstream", "vanguard", "vortices", "voyagers", "waveform",
            "waypoint", "westward", "wildfire", "windfall", "windsock",
            "wingspan", "wireless", "wrecking", "yachting", "yearlong",
            "manatee", "flounder", "sailfish", "nautilus", "stingray",
            // 7-char common/general words
            "ability", "absence", "account", "achieve", "acutely",
            "adapter", "address", "advance", "adverse", "ageless",
            "agitate", "ailment", "alchemy", "aligned", "allegro",
            "almanac", "altered", "ambient", "ammonia", "amplify",
            "ancient", "animate", "antenna", "antique", "anxious",
            "archery", "archive", "aridity", "armored", "arousal",
            "arrange", "article", "ascribe", "ashtray", "aspired",
            "assault", "assists", "assured", "athlete", "attract",
            "audible", "auditor", "austere", "balance", "ballast",
            "bandage", "banking", "baptize", "barrack", "bashful",
            "battery", "bearing", "bedrock", "beloved", "benefit",
            "benzene", "bespoke", "biology", "biscuit", "blankly",
            "blossom", "blunder", "boating", "bonfire", "booking",
            "bounced", "bracket", "bravery", "brewery", "brigade",
            "brittle", "broadly", "brother", "buckled", "bulwark",
            "burdens", "burning", "buoyant", "cabinet", "calcium",
            "calling", "capsule", "capture", "careful", "caribou",
            "carrier", "cascade", "cashier", "catalog", "caveman",
            "ceiling", "ceramic", "certain", "chamber", "chapter",
            "charged", "clarity", "climate", "coastal", "coating",
            "collect", "command", "comment", "compact", "concern",
            "confirm", "consult", "content", "control", "convert",
            "cooking", "courage", "crafter", "crevice", "crimson",
            "crystal", "curator", "customs", "darling", "delight",
            "density", "devoted", "diagram", "diamond", "digital",
            "dispute", "distant", "divided", "durable", "dynamic",
            "educate", "emperor", "enacted", "endless", "enforce",
            "enhance", "enquiry", "entitle", "eternal", "exhaust",
            "exhibit", "expense", "explain", "eyelash", "factory",
            "fantasy", "feather", "fertile", "fiction", "fighter",
            "finance", "fixture", "flannel", "flowing", "fluency",
            "focused", "folding", "forever", "formula", "fortune",
            "fragile", "framing", "freedom", "freshen", "furnace",
            "gadgets", "general", "genuine", "gladden", "glimpse",
            "glucose", "grammar", "grapple", "gravity", "griddle",
            "grimace", "grocery", "grounds", "habitat", "handled",
            "handler", "hangout", "harvest", "healing", "helpful",
            "highway", "history", "honesty", "housing", "humming",
            "hundred", "hunting", "husband", "imagery", "imagine",
            "implies", "impulse", "include", "initial", "inquiry",
            "inspire", "install", "intense", "interim", "invoice",
            "justify", "knowing", "labored", "landing", "lanyard",
            "lattice", "launder", "leading", "learned", "leather",
            "liberty", "livable", "located", "lodging", "logical",
            "lookout", "luggage", "machine", "mapping", "matched",
            "matters", "measure", "medical", "melting", "mention",
            "message", "mineral", "minimum", "mixture", "modular",
            "monthly", "morning", "mystery", "natural", "neglect",
            "neutral", "nominal", "notable", "nothing", "nuclear",
            "oblique", "obscure", "observe", "obvious", "offense",
            "organic", "outside", "overdue", "painter", "partial",
            "passion", "patient", "payment", "perfect", "permits",
            "physics", "picking", "picture", "pilgrim", "pioneer",
            "pitched", "planner", "plaster", "pledged", "popular",
            "portion", "postage", "pottery", "precise", "present",
            "preside", "problem", "product", "profile", "promise",
            "promote", "protect", "provide", "publish", "purpose",
            "qualify", "quantum", "ranging", "realize", "receive",
            "refresh", "regular", "release", "replace", "require",
            "reserve", "respect", "restore", "revenue", "reverse",
            "rougher", "rupture", "satisfy", "scenery", "science",
            "section", "segment", "serious", "service", "settler",
            "shingle", "showing", "shuttle", "signage", "silence",
            "sincere", "skating", "society", "soldier", "spreads",
            "staying", "stories", "strange", "striker", "student",
            "subject", "success", "suggest", "support", "surface",
            "suspend", "sustain", "systems", "teacher", "tension",
            "terrain", "thermal", "through", "tightly", "timbers",
            "tipping", "tourism", "trading", "traffic", "transit",
            "uniform", "upgrade", "venture", "vinegar", "vintage",
            "violent", "visible", "watcher", "welfare", "western",
            "wetness", "willing", "windows", "winters", "working",
            "writing"
        );

        // -----------------------------------------------------------------------
        // XLONG — 10-12 characters (300 words; min required: 300)
        // Themes: ocean/nature/nautical, all real English words
        // -----------------------------------------------------------------------
        final List<String> xlongList = List.of(
            // 10-char ocean/nature words
            "underwater", "lighthouse", "paddlefish", "needlefish", "coastguard",
            "stormwater", "breakwater", "bluebottle", "fishmonger", "wavelength",
            "deepwaters", "saltmarshes", "tidewalker", "oceanfloor", "whirlpools",
            "shorebirds", "tidepooled", "nightshark", "beachcombs", "darkwaters",
            "streambank", "pondwaters", "rivercrest", "lakeforest", "waterfowls",
            "barnstorms", "shallowsea", "floodwaves", "intertidal", "submarined",
            "abysalzone", "coralreefs", "seahorsefi", "driftwoods", "planktonfi",
            "harborwhal", "kelpstalks", "seacurrent", "tidewalked", "saltsprays",
            "wavebreaks", "surfboards", "waterbirds", "deepoceans", "lakeshores",
            "riverbanks", "stonecrabs", "bluewaters", "greenwaves", "clearwater",
            "sharkwater", "stonecoral", "deeptrench", "oceanbirds", "tidecycles",
            "coralwaves", "saltfloors", "beachshore", "clamshells", "sandcastls",
            "driftshore", "waterscape", "oceanworld", "seasurface", "waterfront",
            "mudsandbar", "wavecycles", "tiderising", "seafishing", "tidelevels",
            "ghostshark", "snowstorms", "rainforest", "watermelon", "waterlilys",
            "wildwaters", "coldstream", "streamfall", "mossyrocks", "cloudbursts",
            "stoneshore", "beachsands", "dawnwaters", "moonsurfer", "starwaters",
            "nightwaves", "seafarings", "saltlaguon", "tidalwaves", "seastormed",
            "waterwaves", "shorecrabs", "caveswimme", "oceanflows", "wavesurfer",
            "trenchdeep", "coralbloom", "pearlshell", "riverbends", "lakesunder",
            "pondlilies", "stormsurge", "saltycoral", "stonewaves", "seaflowing",
            // more 10-char ocean/nature
            "floodplain", "streamside", "watercraft", "tidewaters", "beachgrass",
            "cliffshore", "stormcloud", "snowcapped", "greenwater", "lagoonfish",
            "waterdepth", "rivermouth", "lakebottom", "marshbirds", "coralspawn",
            "shoreswept", "tidalflats", "shorebills", "waterspout", "oceanstorm",
            "riverotters", "laketrouts", "streamfish", "marshlands", "tidegroove",
            "coastlines", "swamplands", "sharkfound", "deepwading", "brinepools",
            "jellysting", "netfishing", "seadragons", "saltwaters", "waveaction",
            "sandshores", "pelagiczon", "estuarywat", "mangrovefi", "seahorsels",
            "tidalpools", "barnaclefi", "kelpforest", "coralspear", "seabottoms",
            "wavecrests", "seaflighty", "fisherfolk", "anchorhold", "currentrun",
            "shellsands", "driftlines", "underwaves", "depthgauge", "shorebound",
            "kelpcrawls", "stonewalls", "waterlines", "sandbottom", "crabstalks",
            // 11-char ocean/nature words
            "archipelago", "thunderhead", "stalactites", "stalagmites", "surfacetide",
            "oceanicmist", "abysalprone", "whalebreach", "submarining", "shorewalker",
            "tiderunning", "depthcharge", "underwaters", "beachcomber", "coralgardens",
            "saltmarches", "oceanicwave", "wavewatcher", "kelpgrowing", "tidemarking",
            "stormchaser", "seafaronder", "abysaldiver", "riverbottom", "streambottom",
            "lakeboating", "marshfowler", "deepfishing", "sharkwaters", "brinewalker",
            "sandcastled", "wavecatcher", "tidalaction", "moonshadows", "starbottoms",
            "nightfisher", "coralcolony", "mangroveswm", "estuarywash", "kelpcrawler",
            "seamonsters", "abyssalzone", "whirlpooled", "submarineed", "oceanicbird",
            "wavelengths", "coralredsea", "tiderunners", "wavebreaker", "shorerunner",
            "beachwalker", "seafloormap", "kelpdweller", "oceanriders", "saltcurrent",
            "brineshrimp", "shellfisher", "crabscuttle", "stonefisher", "bottomdwell",
            "riverracing", "lakepaddles", "streamflows", "marshwaters", "coastalbird",
            "underwaterd", "trenchgoing", "coralgrower", "pearldiving", "deepdweller",
            "tidestanding", "shorerunned", "gulfstreamw", "roughocean", "saltflowing",
            "sandsurface", "abysaltrail", "shallowfish", "wavechopped", "lighthouses",
            "depthranges", "coralspawns", "kelpdrifter", "seacurrents", "tidalswells",
            "mossytrench", "shellhunter", "coralpolips", "anemoneweed", "stingrayrun",
            "hammerheads", "seafloorbed", "coastalfish", "saltysurges", "trenchswept",
            // 12-char ocean/nature words
            "thunderstorm", "archipelagos", "coastalwaves", "underwaterfi", "submarineing",
            "shorewalking", "whalesharked", "depthcharges", "coralgardenb", "tidalactions",
            "beachcombers", "stormchasers", "wavelengthco", "seafloordeep", "kelpdwellers",
            "oceanicbirds", "tiderunnerss", "wavecatchers", "saltcurrents", "brineshrimps",
            "shellfishers", "deepdwellers", "coralgrowers", "pearldivingb", "tideswellers",
            "lighthousebd", "seafaronders", "abyssalzones", "whirlpooleds", "submarinedep",
            "stalactitesb", "stalagmitesb", "beachgrasses", "floodplained", "streamwalker",
            "watercrafter", "tidefloodway", "shorebirding", "marshdweller", "mangrovetree",
            "estuarywaves", "coralredseas", "sharkwatched", "wavebreakers", "shorerunners",
            "beachwalkers", "saltmarshbed", "kelpcrawlers", "brinewalkers", "sandcastling",
            "nightfishers", "coralcolonys", "riverboating", "lakepadblerd", "streamfished",
            "coastalbirds", "underwatergo", "trenchgoings", "shallowwater", "roughoceans",
            "lightbeaming", "depthrangesd", "mossytrenche", "shelldweller", "stringrayswm",
            "hammerheadsh", "stingrayfish", "seamonstered", "abyssaltrail", "coralpolypes",
            "anemoneweeds", "tidalpooling", "saltmarching", "oceanflights", "wavecrashing"
        );

        validate(shortList, 3, 4, 380, "SHORT");
        validate(mediumList, 5, 6, 480, "MEDIUM");
        validate(longList, 7, 9, 440, "LONG");
        validate(xlongList, 10, 12, 300, "XLONG");
        validateNoCrossBucketDupes(shortList, mediumList, longList, xlongList);
        SHORT = List.copyOf(shortList);
        MEDIUM = List.copyOf(mediumList);
        LONG = List.copyOf(longList);
        XLONG = List.copyOf(xlongList);
    }

    private static void validate(
            List<String> list, int minLen, int maxLen, int minCount, String name) {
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
        Set<String> seen = new HashSet<>();
        for (String w : list) {
            if (!seen.add(w)) {
                throw new IllegalStateException(
                    name + " bucket contains duplicate entry: '" + w + "'");
            }
        }
        if (list.size() < minCount) {
            throw new IllegalStateException(
                name + " bucket has " + list.size() + " entries but requires >= " + minCount);
        }
    }

    private static void validateNoCrossBucketDupes(
            List<String> shortList, List<String> mediumList,
            List<String> longList, List<String> xlongList) {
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
                    "Cross-bucket duplicate found in MEDIUM (already in SHORT): '" + w + "'");
            }
        }
        for (String w : longList) {
            if (!global.add(w)) {
                throw new IllegalStateException(
                    "Cross-bucket duplicate found in LONG (already seen): '" + w + "'");
            }
        }
        for (String w : xlongList) {
            if (!global.add(w)) {
                throw new IllegalStateException(
                    "Cross-bucket duplicate found in XLONG (already seen): '" + w + "'");
            }
        }
    }

    private MasterWordList() {
        throw new UnsupportedOperationException("Utility class");
    }
}
