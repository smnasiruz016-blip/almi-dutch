// RR-484 · the word trainer's list: 96 words in 8 themes of everyday life and KNM, each with an English meaning and an
// example sentence of our own. Original AlmiDutch material; the CvTE word list was not copied.
// Writes src/data/woorden.json and refuses a list in which a word is missing from its example, a meaning is used twice in
// one theme (two right answers), or a word appears twice.
import { writeFileSync } from "node:fs";
import { join } from "node:path";

// word | meaning | example sentence; *…* marks the word as it stands in the sentence
const LIST = {
  "Werk en inkomen": `
de sollicitatie|job application|Haar *sollicitatie* bij het ziekenhuis was goed voorbereid.
het contract|contract|Lees het *contract* goed voordat u tekent.
de werkgever|employer|Mijn *werkgever* betaalt de cursus.
de werknemer|employee|Een *werknemer* heeft recht op vakantie.
de collega|colleague|Ik lunch elke dag met een *collega*.
het loon|wages|Het *loon* staat op de 25e op mijn rekening.
de vakantiedag|day of leave|Ik heb nog één *vakantiedag* over dit jaar.
de proeftijd|trial period|In de *proeftijd* kunnen beide kanten snel stoppen.
de uitkering|benefit payment|Na zijn ontslag vroeg hij een *uitkering* aan.
de vakbond|trade union|De *vakbond* praat met de directie over de werktijden.
de vacature|job vacancy|Ik zag een *vacature* voor kok in de krant.
overwerken|to work overtime|Deze week moet ik twee avonden *overwerken*.`,
  Wonen: `
de huur|rent|De *huur* gaat in juli omhoog.
de huurder|tenant|De nieuwe *huurder* krijgt morgen de sleutel.
de verhuurder|landlord|Bel de *verhuurder* als de verwarming kapot is.
de hypotheek|mortgage|Voor hun huis hebben ze een *hypotheek* bij de bank.
de buurt|neighbourhood|In onze *buurt* is elke zaterdag markt.
de borg|deposit|U krijgt de *borg* terug als de woning schoon is.
de woningcorporatie|housing association|De *woningcorporatie* repareert het dak.
het afval|waste|Wij scheiden ons *afval*: glas, papier en plastic.
verhuizen|to move house|In mei *verhuizen* we naar Zwolle.
de inboedelverzekering|home contents insurance|Na de brand betaalde de *inboedelverzekering* een nieuwe bank en tafel.
de energierekening|energy bill|Door de zonnepanelen is de *energierekening* lager.
de buren|neighbours|Onze *buren* geven de planten water als wij weg zijn.`,
  "Gezondheid en zorg": `
de huisarts|family doctor|Ga met deze pijn eerst naar de *huisarts*.
de apotheek|pharmacy|Het medicijn ligt klaar bij de *apotheek*.
het recept|prescription|Zonder *recept* krijgt u dit medicijn niet.
de bijsluiter|package leaflet|In de *bijsluiter* staat hoe u de pillen inneemt.
de zorgverzekering|health insurance|Een *zorgverzekering* is in Nederland verplicht.
het eigen risico|deductible|Bloedonderzoek gaat vaak van uw *eigen risico* af.
de verwijzing|referral|Met een *verwijzing* kunt u naar de specialist.
de koorts|fever|Het kind heeft *koorts* en blijft thuis.
de spoedeisende hulp|emergency department|Met een gebroken been gaat u naar de *spoedeisende hulp*.
het consultatiebureau|child health clinic|Op het *consultatiebureau* krijgt de baby een prik.
de verloskundige|midwife|De *verloskundige* komt na de bevalling thuis langs.
de tandarts|dentist|Ik laat mijn gebit twee keer per jaar door de *tandarts* controleren.`,
  "Onderwijs en opvoeding": `
de basisschool|primary school|Onze dochter begint in augustus op de *basisschool*.
de middelbare school|secondary school|Na groep acht gaat hij naar de *middelbare school*.
het rapport|school report|Op haar *rapport* staat een acht voor rekenen.
de leerplicht|compulsory education|Door de *leerplicht* moeten kinderen vanaf vijf jaar naar school.
de opleiding|course of study|Zij volgt een *opleiding* tot verpleegkundige.
de stage|work placement|Tijdens zijn *stage* leerde hij veel over het vak.
het huiswerk|homework|Hij maakt zijn *huiswerk* aan de keukentafel.
de ouderavond|parents' evening|Op de *ouderavond* praten we met de leraar.
de kinderopvang|childcare|Op dinsdag gaat ons zoontje naar de *kinderopvang*.
zich inschrijven|to enrol|U kunt zich voor de cursus online *inschrijven*.
het vak|subject|Geschiedenis is haar favoriete *vak*.
de leraar|teacher|De *leraar* legt de som nog een keer uit.`,
  Instanties: `
de aanvraag|application|Uw *aanvraag* voor zorgtoeslag is ontvangen.
het formulier|form|Vul het *formulier* in met een blauwe pen.
de handtekening|signature|Onder de brief staat mijn *handtekening*.
de belastingaangifte|tax return|In maart doe ik mijn *belastingaangifte*.
de toeslag|allowance|Met een laag inkomen krijgt u soms een *toeslag*.
de identiteitskaart|identity card|Neem uw *identiteitskaart* mee naar de balie.
het bezwaar|objection|Bent u het niet eens met de brief? Maak dan *bezwaar*.
de balie|desk|Meld u bij de *balie* op de eerste verdieping.
het bewijsstuk|supporting document|Stuur bij elke aanvraag een *bewijsstuk* mee.
de boete|fine|Wie door rood rijdt, krijgt een *boete*.
de aangifte|police report|Na de inbraak deden we *aangifte* bij de politie.
de gemeente|municipality|Bij de *gemeente* vraagt u een paspoort aan.`,
  "Staat en recht": `
de verkiezingen|elections|Bij de *verkiezingen* kiezen we een nieuwe gemeenteraad.
de grondwet|constitution|In de *grondwet* staan de rechten van iedereen.
de rechter|judge|De *rechter* luistert naar beide kanten.
de wet|law|Volgens de *wet* mag je niet discrimineren.
de Tweede Kamer|House of Representatives|De *Tweede Kamer* stemt vandaag over het plan.
stemmen|to vote|Wie achttien is en de Nederlandse nationaliteit heeft, mag *stemmen*.
de vrijheid van meningsuiting|freedom of speech|Door de *vrijheid van meningsuiting* mag je kritiek geven op de regering.
de gelijke behandeling|equal treatment|Iedereen heeft recht op *gelijke behandeling*.
de minister|minister|De *minister* legt het besluit uit.
de burgemeester|mayor|De *burgemeester* opent het nieuwe buurthuis.
het zelfbeschikkingsrecht|right to self-determination|Door het *zelfbeschikkingsrecht* bepaalt een vrouw zelf met wie ze trouwt.
de rechtsstaat|state under the rule of law|In een *rechtsstaat* moet ook de overheid zich aan de regels houden.`,
  "Omgaan met elkaar": `
de uitnodiging|invitation|We kregen een *uitnodiging* voor de bruiloft.
feliciteren|to congratulate|Op een verjaardag *feliciteren* we ook de familie.
het verzoek|request|Uw *verzoek* om een andere werktijd is goedgekeurd.
de gewoonte|custom|Samen koffie drinken is hier een *gewoonte*.
de visite|visitors|Zondag krijgen we *visite* van mijn schoonouders.
het misverstand|misunderstanding|Het was een *misverstand*: de les begint om negen uur.
de discriminatie|discrimination|*Discriminatie* op het werk kunt u melden.
het vooroordeel|prejudice|Een *vooroordeel* verdwijnt vaak als je iemand leert kennen.
zich verontschuldigen|to apologise|Ik wil me *verontschuldigen* omdat ik te laat ben.
afzeggen|to cancel|Kunt u niet komen? Dan moet u de afspraak *afzeggen*.
de fooi|tip|De ober was vriendelijk, dus we gaven een *fooi*.
het vrijwilligerswerk|volunteer work|Hij doet *vrijwilligerswerk* bij de voedselbank.`,
  "Geschiedenis en land": `
de dijk|dike|De *dijk* beschermt het dorp tegen het water.
de provincie|province|Assen ligt in de *provincie* Drenthe.
de hoofdstad|capital|Amsterdam is de *hoofdstad* van Nederland.
de haven|port|In de *haven* van Rotterdam komen grote schepen aan.
de bezetting|occupation|Tijdens de *bezetting* was er weinig te eten.
de bevrijding|liberation|Op 5 mei vieren we de *bevrijding*.
de herdenking|remembrance ceremony|Bij de *herdenking* op 4 mei zijn we twee minuten stil.
de slavernij|slavery|In 1863 schafte Nederland de *slavernij* in Suriname af.
de watersnoodramp|flood disaster|Bij de *watersnoodramp* van 1953 stroomde Zeeland onder water.
de grens|border|Maastricht ligt dicht bij de *grens* met België.
de bevolking|population|De *bevolking* van de stad groeit snel.
de polder|reclaimed land|In de *polder* lag vroeger een meer.`,
};

const out = [], bad = [], seen = new Set();
for (const [theme, text] of Object.entries(LIST)) {
  const rows = text.trim().split("\n").map((l) => l.split("|"));
  if (rows.length !== 12) bad.push(`${theme}: ${rows.length} words`);
  const means = new Set();
  for (const [word, meaning, marked] of rows) {
    const m = marked?.match(/\*([^*]+)\*/);
    const core = word.replace(/^(de|het|zich) /, "");
    if (!m) { bad.push(`${word}: no marked word`); continue; }
    if (m[1].toLowerCase() !== core.toLowerCase()) bad.push(`${word}: the sentence has "${m[1]}"`);
    if (means.has(meaning)) bad.push(`${theme}: meaning "${meaning}" twice`);
    if (seen.has(word)) bad.push(`${word} twice`);
    means.add(meaning); seen.add(word);
    out.push({ id: `w${String(out.length + 1).padStart(3, "0")}`, theme, word, meaning, before: marked.slice(0, m.index), shown: m[1], after: marked.slice(m.index + m[0].length) });
  }
}
if (bad.length) { console.error(bad.join("\n")); process.exit(1); }
writeFileSync(join(import.meta.dirname, "..", "..", "src", "data", "woorden.json"), JSON.stringify(out, null, 1) + "\n");
console.log(`✓ ${out.length} words in ${Object.keys(LIST).length} themes`);
