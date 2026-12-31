# WHAT SOUNDS THE SAME IN DUTCH, AS SPOKEN IN THE NETHERLANDS (used by ear-check.py and short-clips.py).
# Compare rule (ours, stated once): capitals and punctuation do not count; a number in digits is the number in words; a letter is its name (B = bee);
# hyphens and spaces inside a compound are not heard. Two spellings of one sound are equal: ij = ei, ou = au, and d / b at the end of a word sound
# like t / p (word = wordt, hij = hei). Other pairs with the same sound are listed in SAME. What CAN be heard counts: man / maan, een / één,
# mooi / mooie, deze / dezen, alsjeblieft / alstublieft. There is no "nearly right".
import re
import unicodedata

LANG = "nl"
LEAD = "Luister en herhaal."
# The names help with a sentence; one word alone gets LEAD instead (names do harm there: measured in the French course).
NAMES = "Nederlands uit Nederland, in Den Haag. Marieke de Vries, Sana Javed, Kamran, Hamza, Salma, Adam, meneer Jansen, mevrouw Smit, dokter Bakker, Regentessekwartier, Scheveningen, Delft, Faisalabad, Lahore, Tanger, ov-chipkaart, alstublieft."
ONES = "nul één twee drie vier vijf zes zeven acht negen tien elf twaalf dertien veertien vijftien zestien zeventien achttien negentien".split()
TENS = "_ _ twintig dertig veertig vijftig zestig zeventig tachtig negentig".split()
ORDS = "_ eerste tweede derde vierde vijfde zesde zevende achtste negende tiende".split()
LETTERS = dict(zip("abcdefghijklmnopqrstuvwxyz", "aa bee cee dee ee ef gee haa ie jee kaa el em en_ oo pee kuu er_ es tee uu vee wee iks ypsilon zet".split()))
LETTERS_ALSO = {"ah": "aa", "a": "aa", "be": "bee", "ce": "cee", "see": "cee", "de": "dee", "eh": "ee", "eff": "ef", "ge": "gee", "ha": "haa", "hah": "haa", "ka": "kaa", "ell": "el", "emm": "em", "enn": "en_", "en": "en_", "er": "er_", "err": "er_", "oh": "oo", "pe": "pee", "ku": "kuu", "kú": "kuu", "que": "kuu", "ess": "es", "te": "tee", "thee": "tee", "uh": "uu", "ve": "vee", "we": "wee", "ix": "iks", "x": "iks", "zed": "zet", "ij": "ei", "ypsilon": "ypsilon", "ipsilon": "ypsilon", "i": "ie", "air": "er_"}
SAME = ["oké ok okay", "wc wécé weecee", "cd ceedee", "tv teevee", "euro euroo", "urdu urdoe oerdoe oerdu ordoe", "halal hallal", "cricket kricket krikket criquet", "email e-mail", "kilo kilo's_", "station stasion", "sorry sorrie", "elektricien electricien elektriciën", "zee see_", "menu menuu", "cadeau kado cado", "thee tee", "balie bali", "hei hey",
        # names: only other ways to write the same sound
        "sana sanaa saana sahna", "javed javet djaved javèd javeed javeet djaveed javid", "kamran camran kamraan", "hamza hamsa hamzah hamzaa", "marieke marike mariecke", "salma selma_", "smit smid", "jansen janssen janse_", "regentessekwartier regentessenkwartier regentessekwartie_", "faisalabad faizalabad faisalabat faisalabaad", "lahore lahoor lahor", "tanger tangers_", "scheveningen schevening_"]


def number(n):
    if n < 20:
        return ONES[n]
    if n < 100:
        t, u = divmod(n, 10)
        return TENS[t] if u == 0 else ("een" if u == 1 else ONES[u]) + ("ën" if ONES[u].endswith("e") else "en") + TENS[t]
    if n < 1000:
        h, r = divmod(n, 100)
        return ("" if h == 1 else ONES[h]) + "honderd" + ("" if r == 0 else number(r))
    if n < 100000:
        k, r = divmod(n, 1000)
        return ("" if k == 1 else number(k)) + "duizend" + ("" if r == 0 else " " + number(r))
    return " ".join(ONES[int(d)] for d in str(n))


def year(n):
    """1995 = negentienhonderdvijfennegentig or negentien vijfennegentig; the second form is made here"""
    return number(n // 100) + " " + number(n % 100) if 1100 <= n < 2000 and n % 100 else number(n)


def hundreds(n):
    return number(n // 100) + "honderd" + (number(n % 100) if n % 100 else "") if 1100 <= n < 2000 else number(n)


CLASS = {}
for group in SAME:
    g = [w.replace("-", "") for w in group.split() if not w.endswith("_")]
    for w in g:
        CLASS[w] = g[0]
ABC = "a-zàáâäçèéêëíîïóôöúüû"


def fold(w):
    """two spellings of one sound (standard Dutch): ij / ei, ou / au, final d and dt like t, final b like p"""
    w = w.replace("ij", "ei").replace("ou", "au")
    return re.sub(r"b$", "p", re.sub(r"(?:dt|d)$", "t", w)) if len(w) > 2 else w


def words(s, digits="number", letters=False, folded=True):
    """what is heard, as a list of sounds-alike classes"""
    s = unicodedata.normalize("NFC", s).replace("ĳ", "ij").replace("Ĳ", "IJ").replace("’", "'").replace("‘", "'").replace("\u00a0", " ")
    if letters:  # S, A, N, A → the listener writes SANA; IJ is one letter
        s = re.sub(r"\b(?!IJ\b)[A-Z]{2,}\b", lambda m: " ".join(m[0]), s)
        s = re.sub(r"\bgriekse? (?:ij|ei|y)\b|\bi[- ]grec\b", "ypsilon", s.lower())
    s = s.lower()
    s = re.sub(r"\bnr\.", "nummer", re.sub(r"\bdr\.", "dokter", re.sub(r"\b(?:mevr|mw)\.", "mevrouw", re.sub(r"\bdhr\.", "de heer", s))))
    # a time in digits is read as it stands: 8.30 uur = acht uur dertig. "half negen", "kwart over" must be heard as words
    s = re.sub(r"\b(\d{1,2})[:.](\d\d)(?: ?uur)?\b(?!\.\d)", lambda m: number(int(m[1])) + " uur" + ("" if m[2] == "00" else " " + number(int(m[2]))), s)
    s = re.sub(r"€ ?(\d+)(?:,(\d\d))?", lambda m: f"{m[1]} euro" + (f" {m[2]}" if m[2] and m[2] != "00" else ""), s)
    s = re.sub(r"\b(\d+),(\d\d) ?(?:€|euro)", lambda m: f"{m[1]} euro" + (f" {m[2]}" if m[2] != "00" else ""), re.sub(r"(\d+) ?€", r"\1 euro", s))
    s = re.sub(r"(\d+) ?kg\b", r"\1 kilo", s)
    s = re.sub(r"(?<=\d)[.](?=\d{3}\b)", "", s)
    s = re.sub(r"\b(10|[1-9])(?:e|ste|de)\b", lambda m: ORDS[int(m[1])], s)
    say = {"number": lambda d: hundreds(int(d)), "year": lambda d: year(int(d)), "digits": lambda d: " ".join(ONES[int(x)] for x in d)}[digits]
    s = re.sub(r"\d+", lambda m: " " + say(m[0]) + " ", s)
    s = re.sub(rf"(?<=[{ABC}])-(?=[{ABC}])", "" if not letters else " ", s)
    out = []
    for w in re.findall(rf"'?[{ABC}]+(?:'[{ABC}]+)*", s):
        if letters:
            w = LETTERS.get(w, w)
            w = LETTERS_ALSO.get(w, w)
        w = CLASS.get(w, w)
        out.append(fold(w) if folded else w)
    return out


def same(want, heard, voice=""):
    a, plain = words(want), "".join(words(want, folded=False))
    has_digit = re.search(r"\d", heard)
    for mode in ["number"] + (["digits", "year"] if has_digit else []):
        # nor is it heard where the border between two parts of a compound is written: goed koop, ov chipkaart
        b = words(heard, mode)
        if a == b or "".join(a) == "".join(b) or plain == "".join(words(heard, mode, folded=False)):
            return True
    # the listener sometimes writes a short sentence twice; the clip's length is measured, so a clip that really says it twice fails there
    if any(len(b) == k * len(a) and b == a * k for b in (words(heard), words(heard, "digits")) for k in (2, 3)):
        return True
    spelled = re.search(r"\b[A-Z][-,.] ?[A-Z]\b", want)
    bare = want.strip(" .!?")
    if words(want, letters=True) == words(heard, letters=True) and (spelled or len(bare) == 1 or bare == "IJ"):
        return True
    # letters said one by one may be written as one word: S, A, N, A → SANA
    if spelled:
        raw = lambda s: re.sub(r"[^a-z]", "", s.lower())
        return raw(want) == raw(heard)
    return False


RULES = [  # want, heard, is it the same sound?
    ("thee", "Tee.", True), ("Sana Javed?", "Sana Javid.", True), ("Sana Javed?", "Sana Jafet", False), ("balie", "Bali.", True), ("hij", "Hey!", True), ("R", "Air.", True), ("Sana Javed?", "Sana Javeet?", True), ("Sana Javed?", "Sana Jeeft", False),
    ("te", "Tee", False), ("jullie", "Juli", False), ("vis", "Fis", False), ("willen", "wille", False), ("broer", "boer", False), ("ui", "O", False),
    ("Hij woont in Den Haag.", "hij woont in den haag", True), ("ov-chipkaart", "OV chipkaart.", True), ("goedkoop", "Goed koop.", True), ("wij", "Wei.", True), ("Hij heeft koud.", "Hij heeft kaud.", True), ("hoofd", "Hooft.", True), ("wc", "WC", True), ("tweeëndertig", "32", True), ("zevenentwintig", "27", True), ("eenentwintig", "21", True), ("honderd", "100", True), ("honderdtwintig", "120", True), ("tweeduizend", "2000", True), ("tweeduizend vijf", "2005", True), ("één", "1", True),
    ("negentienhonderdvijfennegentig", "1995", True), ("negentien vijfennegentig", "1995", True), ("Het is acht uur.", "Het is 8.00 uur.", True), ("Het is negen uur.", "Het is 9 uur.", True), ("twee euro vijftig", "€ 2,50", True), ("twee euro vijftig", "2,50 euro", True), ("drie euro", "€3", True), ("één kilo", "1 kg", True), ("eerste", "1e", True), ("nul zes", "06", True), ("half negen", "half 9", True), ("kwart over zeven", "Kwart over 7.", True),
    ("S, A, N, A.", "SANA", True), ("J, A, V, E, D.", "J-A-V-E-D", True), ("B", "Bee.", True), ("H", "Haa.", True), ("IJ", "Ei!", True), ("Y", "Griekse ij.", True), ("K", "Ka.", True), ("Goedemorgen! Luister: A, B, C.", "Goedemorgen, luister. A, B, C.", True), ("'s avonds", "’s Avonds.", True), ("Ik kom uit Pakistan.", "Ik kom uit Pakistan. Ik kom uit Pakistan.", True), ("Met Jansen.", "Met Janssen.", True), ("Meneer De Vries.", "Meneer de Vries.", True),
    ("man", "maan", False), ("een", "één", False), ("een kaartje", "1 kaartje", False), ("mooi", "mooie", False), ("alsjeblieft", "alstublieft", False), ("half negen", "8.30 uur", False), ("half negen", "9.30 uur", False), ("dertien", "dertig", False), ("vier", "vijf", False), ("deze", "dit", False), ("de huur", "de deur", False), ("vis", "fiets", False), ("zoon", "zon", False), ("Ik heb koorts.", "Ik heb koorts, dokter.", False), ("Ik heb koorts.", "Ik heb", False),
    ("Ik woon in Delft.", "Ik woonde in Delft.", False), ("B", "D", False), ("E", "I", False), ("G", "H", False), ("V", "W", False), ("S, A, N, A.", "S, A, M, A.", False), ("jas", "das", False), ("zes", "zeven", False), ("gekookt", "gekocht", False), ("hij", "jij", False), ("wij", "zij", False), ("hoofd", "hoofdpijn", False), ("huis", "huur", False), ("bus", "buis", False), ("Hij komt.", "Hij kwam.", False), ("het", "de", False), ("goed", "goede", False),
    ("Dat is de broer van Sana.", "Dat is de broer van Hamza.", False), ("twee euro vijftig", "€ 2,15", False), ("nee", "Nee, nee, ja.", False), ("haar", "hard", False), ("tweeëndertig", "23", False), ("Ga je mee?", "Ga je mee naar huis?", False),
]
