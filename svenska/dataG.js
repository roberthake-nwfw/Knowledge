// Grammatik-Werkstatt: [vor der Lücke, nach der Lücke, Auswahl, richtige Nummer, Übersetzung]
var GRAMMAR_DRILLS = [
{id:"g-enett", lv:1, title:"en oder ett", rule:"Die meisten Wörter sind en-Wörter, etwa jedes vierte ist ein ett-Wort. Lern jedes Wort mit seinem Artikel.", items:[
 ["Jag har","bil.",["en","ett"],0,"Ich habe ein Auto."],
 ["Vi bor i","hus vid sjön.",["en","ett"],1,"Wir wohnen in einem Haus am See."],
 ["Kan jag få","kaffe?",["en","ett"],0,"Kann ich einen Kaffee bekommen?"],
 ["Vi behöver","bord för fyra.",["en","ett"],1,"Wir brauchen einen Tisch für vier."]]},
{id:"g-best", lv:1, title:"Die bestimmte Form", rule:"Der bestimmte Artikel hängt hinten dran: en bil wird bilen, ett hus wird huset.", items:[
 ["Var är","? (die Toilette)",["toaletten","toalett","toaletter"],0,"Wo ist die Toilette?"],
 ["","är rött. (das Haus)",["Huset","Hus","Husen"],0,"Das Haus ist rot."],
 ["Kan jag få","? (die Rechnung)",["notan","nota","notor"],0,"Kann ich die Rechnung bekommen?"],
 ["","går klockan nio. (die Fähre)",["Färjan","Färja","Färjor"],0,"Die Fähre fährt um neun."]]},
{id:"g-pres", lv:1, title:"Gegenwart auf -r", rule:"In der Gegenwart enden Verben auf -r, für alle Personen gleich: jag bor, du bor, vi bor.", items:[
 ["Jag","i Berlin. (wohnen)",["bor","bo","bodde"],0,"Ich wohne in Berlin."],
 ["Vi","lite svenska. (sprechen)",["pratar","prata","pratade"],0,"Wir sprechen ein bisschen Schwedisch."],
 ["Hon","från Sverige. (kommen)",["kommer","komma","kom"],0,"Sie kommt aus Schweden."],
 ["Barnen","glass. (essen)",["äter","äta","åt"],0,"Die Kinder essen Eis."]]},
{id:"g-pret", lv:1, title:"Vergangenheit", rule:"Verben auf -a bekommen -ade: jobba, jobbade. Häufige unregelmäßige: vara, var. äta, åt. åka, åkte. gå, gick.", items:[
 ["Igår","vi till stranden. (fahren)",["åkte","åker","åka"],0,"Gestern sind wir an den Strand gefahren."],
 ["Jag","trött igår. (sein)",["var","är","vara"],0,"Ich war gestern müde."],
 ["Vi","fisk till middag. (essen)",["åt","äter","ätit"],0,"Wir haben Fisch zum Abendessen gegessen."],
 ["Förra veckan","jag hemma. (arbeiten)",["jobbade","jobbar","jobba"],0,"Letzte Woche habe ich zu Hause gearbeitet."]]},
{id:"g-v2", lv:1, title:"Das Verb auf Platz zwei", rule:"Beginnt der Satz mit einer Zeit oder einem Ort, rückt das Verb vor das Subjekt: Idag regnar det.", items:[
 ["Idag",".",["regnar det","det regnar"],0,"Heute regnet es."],
 ["Imorgon","till Göteborg.",["åker vi","vi åker"],0,"Morgen fahren wir nach Göteborg."],
 ["På kvällen","mat.",["lagar jag","jag lagar"],0,"Am Abend koche ich."],
 ["I Sverige","ofta med kort.",["betalar man","man betalar"],0,"In Schweden zahlt man oft mit Karte."]]},
{id:"g-inte", lv:1, title:"Wohin mit inte?", rule:"Im Hauptsatz steht inte direkt hinter dem Verb: Jag förstår inte.", items:[
 ["Jag","svenska så bra.",["pratar inte","inte pratar"],0,"Ich spreche nicht so gut Schwedisch."],
 ["Vi","tid idag.",["har inte","inte har"],0,"Wir haben heute keine Zeit."],
 ["Det","långt.",["är inte","inte är"],0,"Es ist nicht weit."],
 ["Barnen","fisk.",["gillar inte","inte gillar"],0,"Die Kinder mögen keinen Fisch."]]},
{id:"g-modal", lv:1, title:"Modalverb plus Grundform", rule:"Nach kan, vill, måste, får und ska folgt die Grundform, ohne att.", items:[
 ["Jag måste","nu.",["gå","att gå","går"],0,"Ich muss jetzt gehen."],
 ["Kan du","långsamt?",["prata","pratar","att prata"],0,"Kannst du langsam sprechen?"],
 ["Vi vill","i sjön.",["bada","badar","att bada"],0,"Wir wollen im See baden."],
 ["Får man","här?",["parkera","parkerar","att parkera"],0,"Darf man hier parken?"]]},
{id:"g-poss", lv:1, title:"min, mitt, mina", rule:"min für en-Wörter, mitt für ett-Wörter, mina für die Mehrzahl.", items:[
 ["","hus är rött.",["Mitt","Min","Mina"],0,"Mein Haus ist rot."],
 ["","bil är ny.",["Min","Mitt","Mina"],0,"Mein Auto ist neu."],
 ["","barn älskar glass.",["Mina","Min","Mitt"],0,"Meine Kinder lieben Eis."],
 ["Var är","nycklar?",["mina","min","mitt"],0,"Wo sind meine Schlüssel?"]]},
{id:"g-adj", lv:1, title:"Adjektive anpassen", rule:"en stor bil, ett stort hus, stora bilar. Bei ett-Wörtern kommt -t dazu, in der Mehrzahl -a.", items:[
 ["en","jacka",["varm","varmt","varma"],0,"eine warme Jacke"],
 ["ett","hus",["stort","stor","stora"],0,"ein großes Haus"],
 ["två","barn",["små","liten","litet"],0,"zwei kleine Kinder"],
 ["Huset är",".",["rött","röd","röda"],0,"Das Haus ist rot."]]},
{id:"g-komp", lv:1, title:"Vergleichen", rule:"billig, billigare, billigast. Unregelmäßig wie im Deutschen: bra, bättre, bäst. stor, större, störst.", items:[
 ["Stockholm är","än Uppsala.",["större","störst","stor"],0,"Stockholm ist größer als Uppsala."],
 ["Den här är","av alla.",["billigast","billigare","billig"],0,"Diese ist die billigste von allen."],
 ["Tåget är","än bussen.",["snabbare","snabbast","snabb"],0,"Der Zug ist schneller als der Bus."],
 ["Den här kanelbullen är","!",["bäst","bättre","bra"],0,"Diese Zimtschnecke ist die beste!"]]},
{id:"g-perf", lv:2, title:"Perfekt mit har", rule:"har plus Supinum: har varit, har bott, har ätit, har kommit.", items:[
 ["Jag har","i Sverige två gånger.",["varit","var","vara"],0,"Ich war schon zweimal in Schweden."],
 ["Vi har","här i tre år.",["bott","bor","bodde"],0,"Wir wohnen seit drei Jahren hier."],
 ["Har du","surströmming?",["ätit","åt","äter"],0,"Hast du schon mal Surströmming gegessen?"],
 ["Hon har inte","än.",["kommit","kom","kommer"],0,"Sie ist noch nicht gekommen."]]},
{id:"g-bisats", lv:2, title:"inte im Nebensatz", rule:"Im Nebensatz steht inte vor dem Verb: Jag tror att han inte kommer.", items:[
 ["Jag tror att han",".",["inte kommer","kommer inte"],0,"Ich glaube, dass er nicht kommt."],
 ["Det är synd att du","stanna.",["inte kan","kan inte"],0,"Schade, dass du nicht bleiben kannst."],
 ["Hon sa att hon","hungrig.",["inte var","var inte"],0,"Sie sagte, dass sie nicht hungrig war."],
 ["Vi badar om det",".",["inte regnar","regnar inte"],0,"Wir baden, wenn es nicht regnet."]]},
{id:"g-som", lv:2, title:"som", rule:"som verbindet Satzteile und bleibt immer gleich, egal ob der, die oder das.", items:[
 ["Mannen","bor här är snäll.",["som","vem","vad"],0,"Der Mann, der hier wohnt, ist nett."],
 ["Huset","vi hyr är rött.",["som","vad","vem"],0,"Das Haus, das wir mieten, ist rot."],
 ["Känner du någon","pratar tyska?",["som","vem","vilken"],0,"Kennst du jemanden, der Deutsch spricht?"],
 ["Det enda","saknas är solen.",["som","vad","vem"],0,"Das Einzige, was fehlt, ist die Sonne."]]},
{id:"g-indir", lv:2, title:"Indirekte Fragen", rule:"Im indirekten Fragesatz steht das Subjekt vor dem Verb. Bei Ja-Nein-Fragen kommt om dazu.", items:[
 ["Vet du när","?",["tåget går","går tåget"],0,"Weißt du, wann der Zug fährt?"],
 ["Jag undrar","de är hemma.",["om","att","när"],0,"Ich frage mich, ob sie zu Hause sind."],
 ["Kan du säga var","?",["stranden ligger","ligger stranden"],0,"Kannst du sagen, wo der Strand ist?"],
 ["Jag vet inte varför hon",".",["inte kom","kom inte"],0,"Ich weiß nicht, warum sie nicht gekommen ist."]]},
{id:"g-plur", lv:2, title:"Die Mehrzahl", rule:"Fünf Muster: -or (flickor), -ar (bilar), -er (städer), -n (äpplen) oder ohne Endung (hus).", items:[
 ["två","(Mädchen)",["flickor","flickar","flickaer"],0,"zwei Mädchen"],
 ["tre","(Autos)",["bilar","bilor","biler"],0,"drei Autos"],
 ["många","(Städte)",["städer","stadar","stador"],0,"viele Städte"],
 ["två","(Häuser)",["hus","husar","huser"],0,"zwei Häuser"]]},
{id:"g-dubbel", lv:2, title:"Doppelte Bestimmtheit", rule:"Vorne den, det oder de, hinten die Endung, das Adjektiv auf -a: det stora huset.", items:[
 ["","stora huset",["det","den","de"],0,"das große Haus"],
 ["","nya skorna",["de","den","det"],0,"die neuen Schuhe"],
 ["den gamla","",["kyrkan","kyrka","kyrkor"],0,"die alte Kirche"],
 ["det","barnet",["lilla","liten","litet"],0,"das kleine Kind"]]},
{id:"g-sin", lv:2, title:"sin oder hans", rule:"sin zeigt auf das Subjekt desselben Satzes zurück, hans und hennes auf jemand anderen.", items:[
 ["Erik älskar","fru.",["sin","hans","sitt"],0,"Erik liebt seine (eigene) Frau."],
 ["Anna ringer","mamma.",["sin","hennes","sitt"],0,"Anna ruft ihre (eigene) Mutter an."],
 ["Barnen leker med","vänner.",["sina","deras","sin"],0,"Die Kinder spielen mit ihren Freunden."],
 ["Johan är här. Jag känner","bror.",["hans","sin","sina"],0,"Johan ist hier. Ich kenne seinen Bruder."]]},
{id:"g-kond", lv:2, title:"Wenn und würde", rule:"om plus Vergangenheit, dann skulle plus Grundform: Om jag hade tid, skulle jag segla.", items:[
 ["Om jag hade tid,","jag segla.",["skulle","ska","kommer"],0,"Wenn ich Zeit hätte, würde ich segeln."],
 ["Om jag","du, skulle jag fråga.",["vore","är","blir"],0,"Wenn ich du wäre, würde ich fragen."],
 ["Om vi bodde vid en sjö,","vi bada varje dag.",["skulle","ska","kommer"],0,"Wenn wir an einem See wohnten, würden wir jeden Tag baden."],
 ["Om jag","mer pengar, skulle jag köpa en båt.",["hade","har","haft"],0,"Wenn ich mehr Geld hätte, würde ich ein Boot kaufen."]]},
{id:"g-passiv", lv:2, title:"Passiv mit -s", rule:"Ein -s am Verb macht das Passiv: hyr wird hyrs (wird vermietet).", items:[
 ["Lägenheten","ut från augusti.",["hyrs","hyr","hyrde"],0,"Die Wohnung wird ab August vermietet."],
 ["Frukost","mellan sju och tio.",["serveras","serverar","servera"],0,"Frühstück wird zwischen sieben und zehn serviert."],
 ["Blanketten","in till Skatteverket.",["skickas","skickar","skicka"],0,"Das Formular wird beim Skatteverket eingereicht."],
 ["Här","svenska och engelska.",["talas","talar","tala"],0,"Hier wird Schwedisch und Englisch gesprochen."]]},
{id:"g-darfor", lv:2, title:"därför und eftersom", rule:"Nach därför kommt das Verb zuerst. Nach eftersom bleibt die normale Reihenfolge.", items:[
 ["Det regnade, därför","inne.",["stannade vi","vi stannade"],0,"Es hat geregnet, deshalb sind wir drinnen geblieben."],
 ["Vi åker tidigt eftersom","klockan åtta.",["färjan går","går färjan"],0,"Wir fahren früh, weil die Fähre um acht geht."],
 ["Jag är trött, därför","tidigt.",["går jag och lägger mig","jag går och lägger mig"],0,"Ich bin müde, deshalb gehe ich früh ins Bett."],
 ["Hon är glad eftersom","sol.",["det är","är det"],0,"Sie ist froh, weil die Sonne scheint."]]}
];
