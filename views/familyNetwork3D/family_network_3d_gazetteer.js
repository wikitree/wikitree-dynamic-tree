/*
 * 3D Family Network: where on the map a place is, going by its country and its county, state or the like. WikiTree gives no
 * coordinates, only the names that people typed.
 */

// "Name/other names latitude longitude", with the name that is shown first. A ~ marks the places that contain others here, or
// that overlap them: someone who was in one of those and then in one of the others hasn't necessarily moved.
const REGIONS = {
    "United States": `Alabama/Ala/AL 32.8 -86.8|Alaska/AK 62 -150|Arizona/AZ 33.8 -111.8|Arkansas/Ark/AR 34.9 -92.4|California/Calif/CA 37 -120|
        Colorado/Colo/CO 39.1 -105.3|Connecticut/Conn/CT 41.6 -72.7|Delaware/DE 39 -75.5|District of Columbia/DC/Washington DC 38.9 -77|
        Florida/Fla/FL 28.5 -81.7|Georgia/GA 32.8 -83.5|Hawaii/HI 19.6 -155.5|Idaho/ID 43.7 -114.5|Illinois/Ill/IL 40.1 -89.2|
        Indiana/Ind/IN 39.9 -86.3|Iowa/IA 42 -93.4|Kansas/Kan/Kans/KS 38.5 -98.3|Kentucky/KY 37.6 -85.3|Louisiana/LA 30.9 -92.2|
        Maine/ME 45.1 -69.2|Maryland/MD 39.2 -76.8|Massachusetts/Mass/MA/Massachusetts Bay/Plymouth Colony/New Plymouth 42.3 -71.8|
        Michigan/Mich/MI 43.3 -84.6|Minnesota/Minn/MN 45.6 -94.5|Mississippi/Miss/MS 32.7 -89.7|Missouri/MO 38.4 -92.5|Montana/MT 47 -109.6|
        Nebraska/Neb/Nebr/NE 41.3 -99.2|Nevada/NV 39.3 -117|New Hampshire/NH 43.5 -71.6|New Jersey/NJ/East Jersey/West Jersey 40.2 -74.6|
        New Mexico/NM 34.6 -106.1|New York/NY/New Netherland/Nieuw-Nederland/New York City 42.4 -74.9|
        North Carolina/NC 35.6 -79.4|North Dakota/ND 47.4 -100.5|Ohio/OH 40.3 -82.8|Oklahoma/Okla/OK/Indian Territory 35.5 -97.3|
        Oregon/Ore/OR 44.1 -121|Pennsylvania/Penn/Penna/PA 40.8 -77.5|Rhode Island/RI/Rhode Island and Providence Plantations 41.7 -71.5|
        South Carolina/SC 33.9 -80.9|South Dakota/SD/Dakota 44.3 -99.5|Tennessee/Tenn/TN 35.8 -86.5|Texas/Tex/TX/Republic of Texas 31.3 -98.5|
        Utah/UT/Deseret 40 -111.7|Vermont/VT 44 -72.7|Virginia/VA 37.5 -78.3|Washington/Wash/WA 47.4 -120.6|
        West Virginia/WV 38.7 -80.6|Wisconsin/Wis/Wisc/WI 44.1 -89.6|Wyoming/WY 43 -107.5|New England~ 43 -71.6`,
    "Canada": `Ontario/ON/Canada West/Upper Canada 44.3 -79.6|Quebec/QC/PQ/Québec/Canada East/Lower Canada/Bas-Canada 46.7 -72.4|
        Nova Scotia/NS/Acadia/Acadie 45 -63.4|New Brunswick/NB 46.4 -66.3|Prince Edward Island/PE/PEI/Île Saint-Jean 46.3 -63.2|
        Newfoundland and Labrador/NL/Newfoundland/NF 48.6 -55.6|Manitoba/MB 50.3 -98.2|Saskatchewan/SK 51.8 -105.8|
        Alberta/AB 52.4 -113.6|British Columbia/BC 50.2 -121.5|Yukon/YT 61.5 -135.3|Northwest Territories/NT/NWT 62.6 -114.3|
        Nunavut/NU 64.5 -95`,
    "England": `Bedfordshire/Beds 52.1 -0.45|Berkshire/Berks 51.45 -1.1|Buckinghamshire/Bucks 51.8 -0.8|
        Cambridgeshire/Cambs/Huntingdonshire/Hunts 52.35 0|Cheshire/Ches 53.2 -2.55|Cornwall/Kernow 50.4 -4.85|
        Cumberland/Cumbria 54.7 -3.1|Westmorland 54.45 -2.65|Derbyshire/Derbys 53.1 -1.6|Devon/Devonshire 50.75 -3.75|
        Dorset/Dorsetshire 50.8 -2.35|Durham/County Durham/Co Durham 54.75 -1.75|Essex 51.8 0.6|
        Gloucestershire/Glos/Gloucester/Bristol/South Gloucestershire 51.75 -2.25|Hampshire/Hants/Southampton 51.1 -1.3|
        Herefordshire 52.1 -2.75|Hertfordshire/Herts 51.8 -0.2|Isle of Wight 50.68 -1.3|Kent 51.2 0.75|
        Lancashire/Lancs/Greater Manchester/Merseyside/Manchester/Liverpool 53.75 -2.55|Leicestershire/Leics 52.65 -1.15|
        Lincolnshire/Lincs 53.1 -0.25|London/Middlesex/Middx/Greater London/City of London 51.52 -0.12|Norfolk 52.65 1|
        Northamptonshire/Northants 52.3 -0.85|Northumberland/Tyne and Wear/Northumbria 55.25 -2|Nottinghamshire/Notts 53.1 -1|
        Oxfordshire/Oxon 51.8 -1.3|Rutland 52.65 -0.65|Shropshire/Salop 52.65 -2.75|Somerset/Somersetshire/Avon 51.1 -2.95|
        Staffordshire/Staffs 52.85 -2.05|Suffolk 52.2 1|Surrey 51.25 -0.4|Sussex/East Sussex/West Sussex 50.95 -0.15|
        Warwickshire/Warks/West Midlands/Birmingham 52.35 -1.6|Wiltshire/Wilts 51.3 -1.95|Worcestershire/Worcs 52.2 -2.2|
        Yorkshire/Yorks/West Yorkshire/North Yorkshire/South Yorkshire/East Yorkshire/West Riding of Yorkshire/East Riding of Yorkshire/North Riding of Yorkshire/East Riding/West Riding/North Riding/Humberside/Cleveland 53.95 -1.35`,
    "Scotland": `Aberdeenshire/Aberdeen 57.25 -2.6|Angus/Forfarshire/Forfar/Dundee 56.7 -2.9|Argyll/Argyllshire/Argyll and Bute/Argyle 56.2 -5.3|
        Ayrshire/Ayr/East Ayrshire/South Ayrshire/North Ayrshire 55.45 -4.5|Banffshire/Banff 57.5 -3|Berwickshire/Berwick 55.75 -2.4|Bute/Buteshire 55.83 -5.05|
        Caithness 58.4 -3.5|Clackmannanshire/Clackmannan 56.15 -3.75|Dumfriesshire/Dumfries/Dumfries and Galloway 55.2 -3.5|
        Dunbartonshire/Dumbartonshire/Dumbarton 56 -4.55|East Lothian/Haddingtonshire/Haddington 55.95 -2.75|Fife/Fifeshire 56.25 -3.1|
        Inverness-shire/Inverness/Invernessshire/Highland/Highlands 57.2 -4.7|Kincardineshire/Kincardine 56.95 -2.45|Kinross-shire/Kinross 56.2 -3.4|
        Kirkcudbrightshire/Kirkcudbright 55 -4.05|Lanarkshire/Lanark/Glasgow/South Lanarkshire/North Lanarkshire 55.7 -3.95|Midlothian/Edinburgh/Edinburghshire/City of Edinburgh 55.87 -3.2|
        Moray/Morayshire/Elginshire/Elgin 57.5 -3.4|Nairnshire/Nairn 57.5 -3.85|Orkney/Orkney Islands 59 -3.1|Peeblesshire/Peebles 55.6 -3.3|
        Perthshire/Perth/Perth and Kinross 56.6 -3.8|Renfrewshire/Renfrew 55.83 -4.55|Ross and Cromarty/Ross-shire/Ross 57.7 -4.8|
        Roxburghshire/Roxburgh/Scottish Borders 55.45 -2.6|Selkirkshire/Selkirk 55.5 -2.95|Shetland/Shetland Islands/Zetland 60.3 -1.3|
        Stirlingshire/Stirling 56.08 -4.1|Sutherland/Sutherlandshire 58.2 -4.5|West Lothian/Linlithgowshire/Linlithgow 55.92 -3.55|
        Wigtownshire/Wigtown/Wigton 54.88 -4.7|Western Isles/Outer Hebrides 58 -6.7`,
    "Wales": `Anglesey/Isle of Anglesey/Sir Fôn 53.28 -4.35|Brecknockshire/Breconshire/Brecon/Brecknock 51.95 -3.4|Caernarvonshire/Carnarvonshire/Caernarfonshire/Caernarfon 53 -4.15|
        Cardiganshire/Ceredigion/Cardigan 52.25 -4.1|Carmarthenshire/Carmarthen/Sir Gaerfyrddin 51.87 -4.15|Denbighshire/Denbigh/Wrexham 53.08 -3.3|
        Flintshire/Flint 53.22 -3.2|Glamorgan/Glamorganshire/West Glamorgan/Mid Glamorgan/South Glamorgan/Cardiff/Morgannwg 51.62 -3.5|
        Merionethshire/Merioneth/Meirionnydd 52.82 -3.8|Monmouthshire/Monmouth/Gwent 51.75 -2.95|Montgomeryshire/Montgomery 52.6 -3.4|
        Pembrokeshire/Pembroke 51.85 -4.9|Radnorshire/Radnor 52.27 -3.25|Gwynedd~ 52.9 -3.9|Powys~ 52.35 -3.4|Dyfed~ 52 -4.3|Clwyd~ 53.1 -3.3`,
    "Ireland": `Antrim/Belfast 54.85 -6.25|Armagh 54.3 -6.6|Carlow 52.7 -6.85|Cavan 54 -7.3|Clare 52.85 -9|Cork 51.95 -8.7|
        Derry/Londonderry 54.9 -6.9|Donegal 54.85 -8|Down 54.35 -5.95|Dublin 53.35 -6.3|Fermanagh 54.35 -7.6|Galway 53.35 -8.8|
        Kerry 52.15 -9.55|Kildare 53.2 -6.8|Kilkenny 52.6 -7.25|Laois/Queens/Queen's/Queens County/Leix 53 -7.35|Leitrim 54.1 -8|Limerick 52.5 -8.75|
        Longford 53.7 -7.75|Louth 53.9 -6.5|Mayo 53.9 -9.3|Meath 53.65 -6.65|Monaghan 54.15 -6.95|Offaly/Kings/King's/Kings County 53.2 -7.7|
        Roscommon 53.75 -8.25|Sligo 54.15 -8.6|Tipperary 52.65 -7.9|Tyrone 54.6 -7.2|Waterford 52.2 -7.6|Westmeath 53.55 -7.45|
        Wexford 52.5 -6.55|Wicklow 53 -6.4|Ulster~ 54.6 -7|Munster~ 52.3 -8.6|Leinster~ 53 -6.9|Connacht~/Connaught~ 53.8 -8.8`,
    "Netherlands": `Groningen/Stad en Lande 53.25 6.7|Friesland/Fryslân 53.1 5.85|Drenthe 52.85 6.6|Overijssel/Overijsel 52.45 6.45|Flevoland 52.5 5.6|
        Gelderland/Gelre 52.05 5.95|Utrecht/Sticht Utrecht 52.08 5.2|Noord-Holland/North Holland/Noord Holland 52.6 4.85|Zuid-Holland/South Holland/Zuid Holland 51.98 4.55|
        Zeeland 51.5 3.85|Noord-Brabant/North Brabant/Noord Brabant/Staats-Brabant 51.55 5.2|Limburg 51.25 5.95|Holland~ 52.3 4.7|Brabant~ 51.55 5.1`,
    "Belgium": `West-Vlaanderen/West Flanders/Flandre-Occidentale/Flandre Occidentale/Leiedepartement 51.05 3.1|Oost-Vlaanderen/East Flanders/Flandre-Orientale/Flandre Orientale/Scheldedepartement 51 3.8|
        Antwerpen/Antwerp/Anvers/Twee Neten 51.2 4.7|Limburg/Belgisch-Limburg/Limbourg/Nedermaas 50.98 5.4|
        Brabant/Vlaams-Brabant/Flemish Brabant/Brussels/Bruxelles/Brussel/Dijle/Brabant wallon/Walloon Brabant/Brussels Hoofdstedelijk Gewest 50.85 4.5|
        Hainaut/Henegouwen/Jemappes 50.5 3.95|Liège/Luik/Lüttich/Liege/Ourthe 50.55 5.7|Namur/Namen/Sambre-et-Meuse 50.3 4.85|Luxembourg/Luxemburg/Forêts 49.95 5.5|
        Vlaanderen~/Flanders~/Flandre~/Graafschap Vlaanderen~/Comté de Flandre~ 51 3.5|Wallonie~/Wallonia~ 50.4 4.9`,
    "France": `Ain 46.1 5.35|Aisne 49.55 3.55|Allier 46.4 3.2|Alpes-de-Haute-Provence/Basses-Alpes 44.1 6.25|Hautes-Alpes 44.65 6.25|Alpes-Maritimes 43.9 7.1|
        Ardèche 44.75 4.4|Ardennes 49.6 4.6|Ariège 42.95 1.5|Aube 48.3 4.15|Aude 43.1 2.4|Aveyron 44.3 2.7|Bouches-du-Rhône/Marseille 43.55 5.1|
        Calvados 49.1 -0.35|Cantal 45.05 2.65|Charente 45.7 0.2|Charente-Maritime/Charente-Inférieure/Aunis/Saintonge 45.8 -0.7|Cher 47.05 2.5|Corrèze 45.35 1.9|
        Corse/Corsica/Haute-Corse/Corse-du-Sud 42.15 9.1|Côte-d'Or 47.4 4.8|Côtes-d'Armor/Côtes-du-Nord 48.45 -2.85|Creuse 46.1 2|Dordogne/Périgord 45.1 0.75|
        Doubs 47.15 6.4|Drôme 44.7 5.15|Eure 49.1 1|Eure-et-Loir 48.4 1.35|Finistère 48.25 -4.05|Gard 44 4.2|Haute-Garonne 43.4 1.2|Gers 43.7 0.45|
        Gironde 44.85 -0.55|Hérault 43.6 3.4|Ille-et-Vilaine 48.15 -1.65|Indre 46.8 1.6|Indre-et-Loire/Touraine 47.25 0.7|Isère 45.25 5.6|Jura 46.75 5.7|
        Landes 43.95 -0.8|Loir-et-Cher 47.6 1.4|Loire 45.7 4.15|Haute-Loire 45.1 3.8|Loire-Atlantique/Loire-Inférieure/Nantes 47.35 -1.65|Loiret 47.9 2.35|
        Lot 44.6 1.6|Lot-et-Garonne 44.35 0.45|Lozère 44.5 3.5|Maine-et-Loire/Anjou 47.4 -0.55|Manche 49.1 -1.35|Marne 48.95 4.25|Haute-Marne 48.1 5.15|
        Mayenne 48.15 -0.65|Meurthe-et-Moselle/Meurthe 48.75 6.15|Meuse 49 5.4|Morbihan 47.85 -2.85|Moselle 49.05 6.65|Nièvre 47.1 3.5|Nord 50.4 3.2|
        Oise 49.4 2.45|Orne/Perche 48.6 0.1|Pas-de-Calais/Artois 50.5 2.3|Puy-de-Dôme 45.75 3.1|Pyrénées-Atlantiques/Basses-Pyrénées/Béarn 43.25 -0.75|
        Hautes-Pyrénées 43.05 0.15|Pyrénées-Orientales/Roussillon 42.6 2.55|Bas-Rhin 48.65 7.55|Haut-Rhin 47.9 7.25|Rhône/Lyon 45.85 4.65|Haute-Saône 47.65 6.1|
        Saône-et-Loire 46.65 4.55|Sarthe 48 0.2|Savoie 45.5 6.45|Haute-Savoie 46.05 6.4|Paris/Seine/Seine-et-Oise/Hauts-de-Seine/Val-de-Marne/Seine-Saint-Denis/Yvelines/Essonne/Val-d'Oise 48.86 2.3|
        Seine-Maritime/Seine-Inférieure 49.65 1|Seine-et-Marne 48.6 2.95|Deux-Sèvres 46.55 -0.35|Somme 49.95 2.3|Tarn 43.8 2.15|Tarn-et-Garonne 44.05 1.3|
        Var 43.45 6.25|Vaucluse 44 5.2|Vendée/Bas-Poitou 46.7 -1.35|Vienne/Haut-Poitou 46.55 0.5|Haute-Vienne 45.9 1.25|Vosges 48.2 6.4|Yonne 47.85 3.55|
        Territoire de Belfort 47.65 6.9|Normandie~/Normandy~/Basse-Normandie~/Haute-Normandie~ 49.1 0.1|Bretagne~/Brittany~ 48.2 -2.8|Picardie~/Picardy~ 49.75 2.8|
        Poitou~/Poitou-Charentes~ 46.5 -0.3|Île-de-France~/Isle de France~ 48.7 2.5|Alsace~/Elsass~/Alsace-Lorraine~/Elsaß-Lothringen~/Grand Est~ 48.4 7.4|Lorraine~/Lothringen~ 48.8 6.3|
        Champagne~/Champagne-Ardenne~ 48.8 4.4|Bourgogne~/Burgundy~/Bourgogne-Franche-Comté~ 47.2 4.6|Franche-Comté~ 47.1 6.1|Provence~/Provence-Alpes-Côte d'Azur~ 43.9 6|
        Languedoc~/Occitanie~/Languedoc-Roussillon~/Midi-Pyrénées~ 43.7 2.7|Auvergne~/Auvergne-Rhône-Alpes~ 45.6 3.3|Rhône-Alpes~ 45.5 5.3|Dauphiné~ 45.1 5.7|
        Gascogne~/Gascony~ 43.8 0.2|Guyenne~/Aquitaine~/Nouvelle-Aquitaine~ 44.6 0|Limousin~ 45.8 1.7|Centre-Val de Loire~/Centre~/Orléanais~ 47.6 1.8|Berry~ 47 2.1|
        Pays de la Loire~ 47.5 -0.8|Hauts-de-France~/Nord-Pas-de-Calais~ 50 2.8|Flandre~/Flandre française~ 50.7 2.8`,
    "Germany": `Schleswig-Holstein/Holstein/Schleswig 54.25 9.7|Hamburg 53.55 10|Bremen 53.1 8.8|Niedersachsen/Lower Saxony/Hannover/Hanover/Oldenburg/Braunschweig/Ostfriesland 52.75 9.2|
        Nordrhein-Westfalen/North Rhine-Westphalia/Westfalen/Westphalia/Rheinland/Rheinprovinz/Rhineland/Rhine Province/Lippe 51.5 7.5|
        Hessen/Hesse/Hessen-Nassau/Hesse-Nassau/Hessen-Kassel/Hessen-Darmstadt/Hesse-Darmstadt/Nassau/Großherzogtum Hessen/Waldeck 50.6 9|
        Rheinland-Pfalz/Rhineland-Palatinate/Pfalz/Palatinate/Rheinpfalz/Kurpfalz 49.75 7.45|Saarland 49.4 6.95|
        Baden-Württemberg/Baden-Wuerttemberg/Württemberg/Wuerttemberg/Baden/Hohenzollern/Kingdom of Württemberg/Königreich Württemberg/Großherzogtum Baden 48.6 9|
        Bayern/Bavaria/Kingdom of Bavaria/Königreich Bayern/Franken 48.95 11.4|Thüringen/Thuringia/Thueringen 50.9 11|Sachsen/Saxony/Königreich Sachsen/Kingdom of Saxony 51.05 13.3|
        Sachsen-Anhalt/Saxony-Anhalt/Anhalt/Provinz Sachsen 52 11.7|Brandenburg 52.4 13.4|Berlin 52.52 13.4|
        Mecklenburg-Vorpommern/Mecklenburg/Mecklenburg-Schwerin/Mecklenburg-Strelitz/Vorpommern 53.75 12.5`,
    "Switzerland": `Bern/Berne 46.95 7.5|Zürich/Zurich 47.4 8.6|Vaud/Waadt 46.6 6.6|Genève/Geneva/Genf 46.2 6.15|Aargau 47.4 8.15|Basel/Basel-Land/Basel-Stadt/Basel-Landschaft/Bâle 47.5 7.7|
        Luzern/Lucerne 47.05 8.1|St. Gallen/Sankt Gallen/St Gallen 47.25 9.2|Thurgau 47.55 9.1|Schaffhausen 47.7 8.6|Graubünden/Grisons 46.65 9.6|Ticino/Tessin 46.3 8.8|Valais/Wallis 46.2 7.6|
        Fribourg/Freiburg 46.7 7.1|Neuchâtel/Neuenburg 47 6.8|Solothurn 47.3 7.6|Glarus 47 9.05|Schwyz 47.05 8.75|Appenzell/Appenzell Ausserrhoden 47.35 9.4|Jura 47.35 7.15`,
    "Sweden": `Skåne/Skåne län/Malmöhus/Kristianstad/Scania 55.9 13.6|Blekinge 56.3 15.1|Halland 56.9 12.8|Småland/Kronoberg/Jönköping/Kalmar 57 15|Öland 56.8 16.7|Gotland 57.5 18.5|
        Västergötland/Skaraborg/Älvsborg/Västra Götaland 58.1 13.2|Bohuslän/Göteborg/Göteborg och Bohus 58.3 11.6|Dalsland 58.9 12.2|Östergötland 58.4 15.6|Södermanland/Sörmland 59 16.7|
        Närke/Örebro 59.15 15.1|Värmland 59.8 13.2|Västmanland 59.7 16.2|Uppland/Uppsala 60 17.8|Stockholm 59.33 18.05|Dalarna/Kopparberg/Dalecarlia 60.8 14.6|Gästrikland 60.6 16.8|
        Hälsingland/Gävleborg 61.5 16.5|Härjedalen 62.2 13.6|Jämtland 63.2 14.4|Medelpad/Västernorrland 62.5 16.9|Ångermanland 63.3 17.8|Västerbotten 64.4 20|Lappland 66.2 18.5|Norrbotten 66.2 22`,
    "Norway": `Østfold 59.35 11.2|Akershus/Viken 60 11.2|Oslo/Christiania/Kristiania 59.92 10.75|Hedmark/Innlandet 61.2 11.3|Oppland 61.4 9.3|Buskerud 60.2 9.3|Vestfold 59.2 10.2|Telemark 59.4 8.6|
        Aust-Agder/Agder 58.7 8.4|Vest-Agder 58.4 7.3|Rogaland/Stavanger 58.95 6.1|Hordaland/Vestland/Bergen 60.3 6.1|Sogn og Fjordane 61.4 6.1|Møre og Romsdal 62.6 7.8|
        Sør-Trøndelag/Trøndelag 63.1 10.3|Nord-Trøndelag 64.2 12|Nordland 66.9 14.3|Troms 69 18.8|Finnmark 70 25`,
    "Denmark": `København/Copenhagen/Hovedstaden 55.68 12.45|Sjælland/Zealand/Frederiksborg/Roskilde/Holbæk/Sorø/Præstø 55.5 11.8|Bornholm 55.13 14.9|Lolland-Falster/Maribo 54.8 11.6|
        Fyn/Odense/Svendborg/Funen 55.3 10.4|Sønderjylland/Syddanmark/Haderslev/Aabenraa/Tønder 55.1 9.1|Ribe 55.5 8.8|Vejle 55.75 9.4|Ringkøbing 56.2 8.6|Viborg 56.5 9.3|Aarhus/Århus/Skanderborg/Midtjylland 56.15 10|
        Randers 56.45 10.2|Aalborg/Nordjylland/Ålborg 56.95 9.9|Hjørring 57.4 10|Thisted 56.95 8.7|Jylland~/Jutland~ 56.3 9.3`,
    "Finland": `Uusimaa/Nyland 60.4 25|Varsinais-Suomi/Turku/Åbo/Turku ja Pori 60.6 22.5|Häme/Tavastland 61 24.4|Savo/Savolax 62.3 27.5|Karjala/Karelia/Pohjois-Karjala 62.7 30|
        Pohjanmaa/Österbotten/Ostrobothnia/Vaasa 63 22.5|Oulu 65 26|Lappi/Lapland 67.5 26.5|Åland/Ahvenanmaa 60.2 20`,
    "Italy": `Piemonte/Piedmont 45 7.9|Valle d'Aosta 45.7 7.4|Lombardia/Lombardy 45.6 9.8|Trentino-Alto Adige/Trentino/Südtirol 46.4 11.3|Veneto 45.6 11.9|Friuli-Venezia Giulia/Friuli 46.1 13.1|
        Liguria/Genova 44.4 8.7|Emilia-Romagna 44.6 11|Toscana/Tuscany/Firenze/Florence 43.5 11.1|Umbria 43 12.5|Marche 43.4 13.1|Lazio/Roma/Rome 41.9 12.7|Abruzzo/Abruzzi 42.2 13.9|
        Molise 41.65 14.6|Campania/Napoli/Naples 40.9 14.7|Puglia/Apulia 41 16.6|Basilicata 40.5 16.1|Calabria 39 16.5|Sicilia/Sicily/Palermo 37.6 14.2|Sardegna/Sardinia 40.1 9`,
    "Australia": `New South Wales/NSW 33.3s 149.6|Victoria/VIC/Port Phillip 37s 144.6|Queensland/QLD/Moreton Bay 26.2s 151.6|South Australia/SA 34.3s 138.8|
        Western Australia/WA/Swan River Colony 31.9s 116.4|Tasmania/TAS/Van Diemen's Land 42.1s 146.8|Northern Territory/NT 13.5s 131.5|
        Australian Capital Territory/ACT 35.4s 149.1`,
    "New Zealand": `Northland 35.5s 173.9|Auckland 37s 174.8|Waikato 38s 175.4|Bay of Plenty 38s 176.8|Gisborne/East Coast 38.4s 177.9|Hawke's Bay/Hawkes Bay 39.6s 176.7|Taranaki 39.3s 174.3|
        Manawatu-Wanganui/Manawatu/Wanganui/Whanganui 40s 175.5|Wellington 41s 175.4|Nelson/Tasman 41.4s 172.9|Marlborough 41.7s 173.7|West Coast/Westland 42.6s 171.4|Canterbury 43.6s 171.7|Otago 45.3s 169.9|Southland 46s 168.3`,
    "South Africa": `Cape Colony/Cape Province/Kaapkolonie/Cape of Good Hope/Kaapprovinsie/Kaap/Western Cape/Cape/De Caep de Goede Hoop/Kaap de Goede Hoop/Wes-Kaap/Kaapland 33.6s 19.6|Eastern Cape/Oos-Kaap 32.3s 26.2|
        Northern Cape/Noord-Kaap 29.8s 21.8|Free State/Orange Free State/Oranje-Vrijstaat/Oranje Vrijstaat/Vrystaat/Oranje-Vrystaat/Orange River Colony/Oranje Vrystaat 28.7s 26.7|Natal/KwaZulu-Natal 28.8s 30.6|
        Transvaal/Gauteng/Zuid-Afrikaansche Republiek/Zuid-Afrikaanse Republiek/Suid-Afrikaanse Republiek/ZAR 25.9s 28.3|Limpopo 23.8s 29.4|Mpumalanga 25.8s 30.3|North West/Noordwes 26.5s 25.6`,
};

// Countries whose middle on the map isn't where most of their people lived, and those that aren't on a map of today. After the
// name comes the country it's in now, if it has regions here. A ~ marks those with others in them.
const COUNTRIES = `England/Eng/Angleterre/Engeland 52.6 -1.4|Scotland/Sct/Schotland/Écosse 56.3 -3.9|Wales/Wls/Cymru 52.3 -3.7|Ireland/Irl/Ierland/Irish Free State/Éire/Republic of Ireland 53.3 -7.8|Northern Ireland=Ireland 54.6 -6.7|
    United Kingdom~/UK~/Great Britain~/GB~/Kingdom of Great Britain~/Britain~ 53.6 -1.9|Isle of Man 54.2 -4.5|Channel Islands 49.4 -2.4|Jersey 49.2 -2.1|Guernsey 49.45 -2.6|
    United States/USA/US/Verenigde Staten/United States of America/The United States/America/Colonial America/British America/British Colonial America/American Colonies/Confederate States of America 39.5 -92|
    British North America~/North America~ 44.5 -72|Canada/Can/Dominion of Canada/Province of Canada 46.3 -76|New France=Canada/Nouvelle-France=Canada 46.95 -71.4|New Netherland=United States/Nieuw-Nederland=United States 41.5 -73.9|
    France/Frankrijk/Frankreich/Royaume de France/Kingdom of France/République française/First French Empire/Premier Empire 47 2.4|Netherlands/Nederland/The Netherlands/Nederlanden/Dutch Republic/Republiek der Zeven Verenigde Nederlanden/Republiek der Zeven Verenigde Provinciën/
    Verenigde Nederlanden/Verenigde Provinciën/Republiek der Verenigde Nederlanden/Koninkrijk der Nederlanden/Koninkrijk Holland/Bataafse Republiek/Bataafsche Republiek/Bataafs Gemenebest/Bataafsch Gemenebest/Seven United Netherlands/Pays-Bas 52.2 5.4|
    Belgium/Belgien/België/Belgie/Belgique/Belgien/Pays-Bas autrichiens/Austrian Netherlands/Oostenrijkse Nederlanden/Zuidelijke Nederlanden/Spanish Netherlands/Spaanse Nederlanden/Pays-Bas espagnols/Southern Netherlands 50.8 4.5|
    Germany/Deutschland/Duitsland/German Empire/Deutsches Reich/Deutsches Kaiserreich/German Confederation/Deutscher Bund/Allemagne/Norddeutscher Bund/West Germany/East Germany 51 10|
    Holy Roman Empire~=Germany/Heiliges Römisches Reich~=Germany/Saint-Empire~=Germany/Heilige Roomse Rijk~=Germany 50.2 10|Prussia~=Germany/Preußen~=Germany/Preussen~=Germany/Kingdom of Prussia~=Germany/Königreich Preußen~=Germany 52.4 13|
    Pomerania/Pommern 53.9 15.5|Posen/Provinz Posen/Province of Posen 52.4 17|Silesia/Schlesien 51 17|East Prussia/Ostpreußen/Ostpreussen 54.2 21|West Prussia/Westpreußen/Westpreussen 54 18.5|
    Austria/Oostenrijk/Österreich 47.8 14.6|Austria-Hungary~/Österreich-Ungarn~/Austro-Hungarian Empire~/Austrian Empire~/Kaisertum Österreich~ 48 16.5|Bohemia/Böhmen 50 14.5|Moravia/Mähren 49.3 16.8|Galicia/Galizien/Galicja 49.8 22.5|
    Switzerland/Zwitserland/Schweiz/Suisse/Svizzera/Swiss Confederation/Schweizerische Eidgenossenschaft/Alte Eidgenossenschaft/Old Swiss Confederacy 46.95 8|Italy/Italia/Kingdom of Italy/Regno d'Italia 42.8 12.5|
    Spain/España 40.3 -3.7|Portugal 39.7 -8.1|Azores/Açores 38 -27|Madeira 32.75 -17|Norway/Norge/Noreg/Norwegen 60.6 9|Sweden/Sverige/Schweden 59.3 15.6|Denmark/Danmark/Dänemark 55.9 9.8|Finland/Suomi 61.8 25.5|
    Iceland/Ísland 64.9 -18.6|Poland/Polska/Kingdom of Poland/Congress Poland/Królestwo Polskie/Polish-Lithuanian Commonwealth 52 19.4|
    Russia/Russian Empire/Imperial Russia/Soviet Union/USSR/Российская империя 55.7 39|Czech Republic/Czechia/Česko/Czechoslovakia/Československo 49.8 15.3|Hungary/Magyarország/Kingdom of Hungary 47.2 19.4|Yugoslavia/Jugoslavija 44.5 19.5|
    Ottoman Empire/Turkey/Türkiye 40 30|India/British India/British Raj/East India Company 22.5 79|Bengal 22.8 88.2|Sri Lanka/Ceylon 7.5 80.7|Myanmar/Burma 20 96|
    Indonesia/Nederlands-Indië/Nederlands Indië/Dutch East Indies/Netherlands East Indies/Nederlands Oost-Indië 6.6s 107.8|Australia/Aus/Australië 33s 146.5|New Zealand/Aotearoa/NZ 40.2s 175.6|
    South Africa/Suid-Afrika/Union of South Africa/Zuid-Afrika/Unie van Suid-Afrika 29.5s 25.5|Zimbabwe/Rhodesia/Southern Rhodesia 18.6s 30.2|British West Indies~/West Indies~ 16.5 -67|Barbados 13.18 -59.55|
    Jamaica 18.1 -77.3|Bermuda 32.3 -64.77|Bahamas 24.7 -77.8|Curaçao 12.2 -69|Suriname/Surinam 5.6 -55.2|Guyana/British Guiana 6.4 -58.4|Mexico/México/New Spain/Nueva España 20.5 -100.5|Brazil/Brasil 21s -46.5|Chile 34.5s -71|
    Argentina 34.5s -60.5|Egypt 29.5 31.1|China 32 113|Hong Kong 22.3 114.15|Singapore 1.35 103.85|Haiti/Saint-Domingue/Haïti 18.9 -72.4|Malta 35.9 14.4|Gibraltar 36.14 -5.35|Israel/Palestine 32 34.9|
    Luxembourg/Luxemburg/Lëtzebuerg 49.75 6.15|Liechtenstein 47.15 9.55|Monaco 43.74 7.42|Estonia/Eesti 58.8 25.6|Latvia/Latvija 56.9 24.9|Lithuania/Lietuva 55.3 24|Belarus 53.7 27.9|
    Ukraine/Україна 49.4 31|Moldova 47.1 28.6|Romania/România 45.7 25|Bulgaria 42.7 25.2|Greece/Hellas/Ελλάδα 38.8 22.7|Croatia/Hrvatska 45.5 16.3|Slovenia/Slovenija 46.1 14.8|
    Slovakia/Slovensko 48.7 19.4|Serbia/Srbija 44.2 20.8|Bosnia and Herzegovina/Bosnia 44.1 17.8|Montenegro 42.8 19.2|North Macedonia/Macedonia 41.6 21.7|Albania 41.1 20|Cyprus 35 33.2|
    Armenia 40.2 44.7|Azerbaijan 40.4 48.5|Syria 34.8 37.2|Lebanon 33.9 35.8|Iraq 33 44|Iran/Persia 34.5 51.5|Pakistan 31 72.7|Bangladesh 23.9 90.2|Thailand/Siam 15.5 101|Vietnam 16.3 107.8|
    Malaysia/Malaya 3.5 102|Philippines 14.8 121|Japan 35.7 138|South Korea/Korea 36.6 127.9|Taiwan 23.8 121|Papua New Guinea 6.5s 145.5|Fiji 17.8s 178|
    Cuba 22.1 -79.5|Puerto Rico 18.2 -66.4|Dominican Republic 18.8 -70.3|Trinidad and Tobago/Trinidad 10.4 -61.3|Antigua and Barbuda/Antigua 17.08 -61.8|Saint Kitts and Nevis/St Kitts/Nevis 17.3 -62.72|Montserrat 16.74 -62.19|
    Grenada 12.12 -61.67|Saint Lucia 13.9 -60.97|Saint Vincent and the Grenadines/St Vincent 13.25 -61.2|Guadeloupe 16.2 -61.6|Martinique 14.65 -61|Danish West Indies/US Virgin Islands/Virgin Islands 17.75 -64.75|
    Belize/British Honduras 17.2 -88.6|Guatemala 14.8 -90.6|Honduras 14.6 -86.8|Nicaragua 12.5 -86|Costa Rica 9.9 -84.1|Panama/Panamá 8.6 -80.1|Colombia 5 -74.3|Venezuela 9.7 -67.6|Ecuador 1.2s -78.8|
    Peru/Perú 11.5s -75.8|Bolivia 17s -66.4|Paraguay 25.4s -57|Uruguay 33.8s -56|Morocco 33.3 -6.8|Algeria/Algérie/French Algeria 36 3|Tunisia 36 9.7|Libya 32 14|Sudan 15 32.6|Ethiopia 9.2 39|
    Kenya 0.7s 36.8|Uganda 0.6 32.5|Tanzania 5.5s 37|Zambia/Northern Rhodesia 14.2s 28|Malawi/Nyasaland 13.6s 33.8|Mozambique 18.7s 34.8|Botswana 23.5s 26|Namibia/South West Africa 21.8s 17|
    Lesotho/Basutoland 29.5s 28.1|Eswatini/Swaziland 26.5s 31.5|Madagascar 19.2s 46.7|Mauritius 20.25s 57.55|Congo/Belgian Congo/Democratic Republic of the Congo 4.8s 16.5|Angola 11.5s 15.5|
    Nigeria 8 6.5|Ghana/Gold Coast 6.7 -1.4|Sierra Leone 8.4 -11.8|Liberia 6.7 -9.7|Senegal 14.6 -16|Gambia 13.45 -15.5|Greenland/Grønland/Kalaallit Nunaat 64.5 -50.5|Faroe Islands/Færøerne/Føroyar 62.05 -6.9|
    Saint Helena/St Helena 15.95s -5.7`;

// What else these countries held at some time, or hold now. Someone who was somewhere in one of them, and then in one of
// those, hasn't necessarily moved; and "Bohemia, Austria" is Bohemia.
const HELD = {
    "United Kingdom": ["England", "Scotland", "Wales", "Ireland", "Northern Ireland"],
    "Ireland": ["Northern Ireland"],
    "British North America": ["United States", "Canada", "New France"],
    "Canada": ["New France"],
    "France": ["New France"],
    "United States": ["New Netherland"],
    "Netherlands": ["New Netherland"],
    "Germany": ["Prussia", "Holy Roman Empire", "Pomerania", "Posen", "Silesia", "East Prussia", "West Prussia"],
    "Prussia": ["Pomerania", "Posen", "Silesia", "East Prussia", "West Prussia", "Poland"],
    "Holy Roman Empire": [
        ...["Austria", "Bohemia", "Moravia", "Pomerania", "Silesia", "Netherlands", "Belgium", "Luxembourg", "France"],
        ...["Switzerland", "Italy", "Prussia"],
    ],
    "Austria-Hungary": [
        ...["Austria", "Bohemia", "Moravia", "Galicia", "Hungary", "Czech Republic", "Poland", "Croatia", "Slovenia"],
        ...["Slovakia", "Romania", "Ukraine", "Serbia", "Italy", "Yugoslavia"],
    ],
    "Austria": ["Bohemia", "Moravia", "Galicia", "Hungary"],
    "Czech Republic": ["Bohemia", "Moravia", "Slovakia"],
    "Poland": ["Pomerania", "Posen", "Silesia", "East Prussia", "West Prussia", "Galicia"],
    "Hungary": ["Slovakia", "Croatia", "Romania"],
    "Yugoslavia": ["Croatia", "Slovenia", "Serbia", "Bosnia and Herzegovina", "Montenegro", "North Macedonia"],
    "Russia": ["Poland", "Finland", "Ukraine", "Belarus", "Lithuania", "Latvia", "Estonia", "Moldova", "East Prussia"],
    "Ukraine": ["Galicia"],
    "Sweden": ["Finland"],
    "Denmark": ["Norway", "Iceland", "Faroe Islands", "Greenland"],
    "Ottoman Empire": ["Greece", "Bulgaria", "Serbia", "Armenia", "Syria", "Lebanon", "Israel", "Cyprus", "Albania"],
    "India": ["Bengal", "Pakistan", "Bangladesh"],
    "Bangladesh": ["Bengal"],
    "British West Indies": [
        ...["Barbados", "Jamaica", "Bermuda", "Bahamas", "Trinidad and Tobago", "Antigua and Barbuda", "Montserrat"],
        ...["Saint Kitts and Nevis", "Grenada", "Saint Lucia", "Saint Vincent and the Grenadines"],
    ],
    "Channel Islands": ["Jersey", "Guernsey"],
    "New France": ["United States"],
    "Mexico": ["United States"],
};
// Whose regions can follow other words without a comma.
const RUN_TOGETHER = ["United States", "Canada", "England", "Scotland", "Ireland"];

/** The same for "Hawke's Bay", "Hawke’s Bay" and "HAWKES BAY"; and for "Skåne" and "Skane". */
const plain = (name) =>
    name
        .toLowerCase()
        .replace(/ß/g, "ss")
        .replace(/ø/g, "o")
        .replace(/æ/g, "ae")
        .normalize("NFD")
        .replace(/[\u0300-\u036f'’‘.]/g, "")
        .replace(/[-–\s]+/g, " ")
        .trim();
/** "Virginia" for "Colony of Virginia", "Virginia Colony" and the like. */
const withoutKind = (name) =>
    name
        .replace(
            /^(the )?((british|royal|crown) )*(province|colony|commonwealth|state|territory|kingdom|duchy) of (the )?/,
            ""
        )
        .replace(/ (colony|province|provincie|territory|bay colony|state)$/, "");
const withoutCounty = (name) =>
    name
        .replace(/^(county|co|city of|sir|provincie|province|dept|departement) (of |de )?/, "")
        .replace(/ (county|co)$/, "");
const isShort = (name) => /^[A-Z]{2,3}$/.test(name);

/** @returns {{name: string, others: string[], lat: number, lon: number, wide: boolean}[]} */
function read(table) {
    return table
        .split("|")
        .map((entry) => entry.trim())
        .filter(Boolean)
        .map((entry) => {
            const [, names, lat, south, lon] = entry.match(/^(.+) ([\d.]+)(s?) (-?[\d.]+)$/s);
            const others = names.split("/").map((name) => name.trim());
            return {
                name: others[0].replace(/[~=].*/, ""),
                within: (others[0].match(/=(.+)/) || [])[1],
                others: others.map((name) => name.replace(/[~=].*/, "")),
                lat: south ? -lat : Number(lat),
                lon: Number(lon),
                wide: others[0].includes("~"),
            };
        });
}

let index = null; // made when it's first needed

function makeIndex() {
    const countries = new Map(); // by any of their names
    for (const entry of read(COUNTRIES)) {
        const { name, lat, lon } = entry;
        // Someone in a country is somewhere in it, so it's always wide where regions are known.
        const place = {
            id: name,
            name,
            country: name,
            regions: REGIONS[entry.within || name] ? entry.within || name : "",
        };
        Object.assign(place, { lat, lon, wide: entry.wide || Boolean(place.regions) });
        for (const other of entry.others) countries.set(plain(other), place);
    }
    const regions = new Map(); // country => the regions by any of their names
    for (const [country, table] of Object.entries(REGIONS)) {
        const known = new Map();
        for (const { name, others, lat, lon, wide } of read(table)) {
            const place = { id: `${name}, ${country}`, name, country, lat, lon, wide };
            for (const other of others) known.set(isShort(other) ? other : plain(other), place);
        }
        regions.set(country, known);
    }
    return { countries, regions };
}

/** The region of this name in this country. Abbreviations have to be in capitals. */
function regionIn(country, text) {
    const known = index.regions.get(country);
    if (!known) return null;
    const letters = text.replace(/\./g, "").trim();
    // "Va." too, as long as it's the only kind of short name that is written like that.
    const short = country === "United States" && /^[A-Z][a-z]$/.test(letters) ? letters.toUpperCase() : letters;
    if (isShort(short) && known.has(short)) return known.get(short);
    const name = plain(text);
    const found = known.get(name) || known.get(withoutKind(name));
    // Many counties of America have the name of a state, or of another county.
    return found || (["United States", "Canada"].includes(country) ? null : known.get(withoutCounty(name))) || null;
}

const countryOf = (text) => index.countries.get(plain(text)) || index.countries.get(withoutKind(plain(text))) || null;

/** A state or the like, given without its country: only if there is just one of this name. */
function regionAnywhere(text, countries) {
    const found = countries.map((country) => regionIn(country, text)).filter(Boolean);
    return found[0] && (found.length === 1 || found[0].country === "United States") ? found[0] : null;
}

/** Splits "Hardin county Kentucky" or "KY. USA" where the state or the country begins. */
function splitEnd(text) {
    const words = text.split(/\s+/);
    for (let i = 1; i < words.length; i++) {
        const end = words.slice(i).join(" ");
        if (countryOf(end) || regionAnywhere(end, RUN_TOGETHER)) return [words.slice(0, i).join(" "), end];
    }
    return null;
}

/**
 * Where a place is, as nearly as its county, state or country tells.
 * @param {string} text such as "Wem, Shropshire, England"
 * @returns {?{id: string, name: string, country: string, lat: number, lon: number, wide: boolean}} `wide` if it could be the
 *   same as a more exact place in the same country; null if it isn't known
 */
export function locate(text) {
    index = index || makeIndex();
    const parts = String(text || "")
        .replace(/\([^)]*\)|\[[^\]]*\]/g, "")
        .split(/[,;]/)
        .map((part) => part.trim())
        .filter((part) => /\p{L}/u.test(part));
    if (!parts.length) return null;
    const last = parts.at(-1);
    if (!countryOf(last) && !regionAnywhere(last, Object.keys(REGIONS))) {
        const split = splitEnd(last);
        if (split) parts.splice(-1, 1, ...split);
    }
    let country = countryOf(parts.at(-1));
    if (plain(parts.at(-1)) === "georgia" && /tbilisi|tiflis|kutaisi|batumi|\bgori\b/i.test(text)) return null;
    if (!country) return regionAnywhere(parts.at(-1), Object.keys(REGIONS));
    parts.pop();
    // "England, United Kingdom" is England, and "Bohemia, Austria" is Bohemia.
    for (let inner = country; inner && parts.length; ) {
        const next = countryOf(parts.at(-1));
        inner = next && (next === country || HELD[country.name]?.includes(next.name)) ? next : null;
        if (!inner) break;
        country = inner;
        parts.pop();
    }
    const held = (HELD[country.name] || []).filter((name) => REGIONS[name]);
    const countries = country.regions ? [country.regions, ...held] : held;
    let wide = null;
    for (const part of parts.reverse()) {
        const region = regionAnywhere(part, countries);
        if (region && !region.wide) return region;
        wide = wide || region;
    }
    return wide || country;
}

/** Whether these could be the same place, as one of them isn't known closely enough, or as only a border moved. */
export function couldBeSame(a, b) {
    if (a.id === b.id) return true;
    const holds = (one, other) => one.wide && one.id === one.country && HELD[one.country]?.includes(other.country);
    if (holds(a, b) || holds(b, a)) return true;
    // The regions of today in a country of the past, such as New France.
    const [first, second] = [a, b].map((p) => p.regions || p.country);
    return first === second && (a.wide || b.wide);
}

/** Every place that is known, to check them. */
export function allPlaces() {
    index = index || makeIndex();
    return [...new Set([...index.countries.values(), ...[...index.regions.values()].flatMap((r) => [...r.values()])])];
}
