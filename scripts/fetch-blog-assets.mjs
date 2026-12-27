#!/usr/bin/env node
/**
 * Fetch, verify, optimise and record the curated poster images used by the blog.
 *
 * Sources (all public APIs, no paid keys required):
 *   - Europeana Record API   https://api.europeana.eu/record/v2{id}.json?wskey=…
 *       (falls back to the client key "api2demo", or set EUROPEANA_API_KEY in .env)
 *   - Art Institute of Chicago API   https://api.artic.edu/api/v1/artworks/{id}
 *   - Wikimedia Commons API   https://commons.wikimedia.org/w/api.php
 *
 * Usage:
 *   npm run fetch:blog            # verify metadata, reuse cached downloads
 *   npm run fetch:blog -- --force # re-download and re-encode every image
 *
 * Output:
 *   public/blog/<article-slug>/<image-key>.jpg   (optimised, max 1400 px wide)
 *   src/data/blog-assets.json                    (verified metadata + captions + credits)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUTPUT_FILE = path.join(ROOT, 'src', 'data', 'blog-assets.json');
const PUBLIC_BLOG_DIR = path.join(ROOT, 'public', 'blog');

const FORCE = process.argv.includes('--force');
const MAX_WIDTH = 1400;
const COMMONS_WIDTH = 1400;
const UA = 'VintagePostersBlog/1.0 (https://vintageposters.online; contact@vintageposters.online)';
const AIC_HEADERS = { 'AIC-User-Agent': UA };

const SOURCE_LABELS = {
  europeana: 'Europeana',
  aic: 'Art Institute of Chicago',
  commons: 'Wikimedia Commons',
};

/* -------------------------------------------------------------------------- */
/* Curated manifest                                                            */
/* -------------------------------------------------------------------------- */

const ARTICLES = [
  {
    slug: 'golden-age-of-travel-posters',
    assets: [
      {
        key: 'red-star-line',
        source: 'europeana',
        europeanaId: '/15508/https___id_kulturpool_at_914ef839_4ccd_4607_a4a6_e51e114d2918_cho',
        sourceUrl: 'https://sammlungenonline.albertina.at/objects/153599',
        title: 'Red Star Line: Antwerpen – Amerika',
        artist: 'Henri Cassiers (1858–1944)',
        date: 'c. 1920s (undated)',
        institution: 'The Albertina Museum, Vienna (via Kulturpool and Europeana)',
        medium: 'Colour lithograph; printed by O. de Rycker & Mendel, Brussels',
        license: 'Public Domain Mark 1.0',
        licenseUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
        credit: 'The Albertina Museum, Vienna / Kulturpool, via Europeana',
        caption:
          'Henri Cassiers turns the crossing into theatre: the liner Finland steams through a violet sea while two men in a rowing boat — one in a red coat, one in orange — watch from the swell. Cassiers, a Belgian painter and poster artist, made the Red Star Line’s Antwerp–America route look like the overture to an opera.',
        alt: 'A large black ocean liner named Finland steams across a purple sea beneath a yellow-and-brown sky, while two men in a rowing boat — one in a red coat with a pipe, one in orange — look toward it; lettering reads Red Star Line, Antwerpen–Amerika, with a Viennese booking imprint at the bottom.',
      },
      {
        key: 'klm-dc2',
        source: 'commons',
        commonsTitle:
          'File:K.L.M. Royal Dutch Airline Fokker- Douglas DC2 To the Continent and the Far East.jpg',
        title: 'K.L.M. Royal Dutch Airlines: Fokker–Douglas DC-2 to the Continent and the Far East',
        artist: 'KLM (designer not recorded)',
        date: '1935',
        institution: 'Smithsonian National Air and Space Museum, Washington, D.C.; image via Wikimedia Commons',
        medium: 'Colour lithograph poster',
        license: 'Public domain',
        licenseUrl: '',
        credit: 'KLM, 1935. Smithsonian National Air and Space Museum, via Wikimedia Commons.',
        caption:
          'Aircraft as geometry — and as theatre. The DC-2 banks over a patchwork of blue fields and a pale route strip, its fuselage sliced open to show the passengers and crew inside. Nothing is atmospheric, everything is directional; the red band at the foot does the selling with a timetable’s confidence.',
        alt: 'A silver cutaway twin-engine KLM airliner with red markings banks over a geometric blue patchwork of fields crossed by a pale diagonal strip; the red band at the bottom reads K.L.M. Royal Dutch Air Lines, Fokker–Douglas DC 2, to the Continent and the Far East.',
      },
      {
        key: 'enit-riviera',
        source: 'commons',
        commonsTitle:
          'File:Flickr - …trialsanderrors - La Riviera italienne, travel poster for ENIT, ca. 1920.jpg',
        title: 'La Riviera italienne: Portofino près de S. Margherita et Rapallo',
        artist: 'Mario Borgoni (1869–1936)',
        date: 'c. 1920',
        institution: 'ENIT (Italian State Tourist Department); image via Wikimedia Commons',
        medium: 'Colour lithograph poster',
        license: 'CC BY 2.0',
        licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
        credit:
          'Mario Borgoni, c. 1920. Digitised by Flickr user trialsanderrors, CC BY 2.0, via Wikimedia Commons.',
        caption:
          'Borgoni looks down past the dark blades of an agave and its tall flower stalk toward Portofino’s pastel houses and blue harbour, so the viewer feels like a guest on a hillside terrace rather than a tourist with a ticket. The message is not the train or the hotel: it is the evening light.',
        alt: 'Dark agave leaves and a tall flower stalk frame a view down onto the pastel houses, church tower and blue harbour of Portofino, with wooded headlands beyond; the panel below reads La Riviera italienne, Portofino près de S. Margherita et Rapallo.',
      },
      {
        key: 'trans-australian-railway',
        source: 'commons',
        commonsTitle:
          'File:Commonwealth Railways poster -- Travel by Trans-Australian Railway, ca 1940.jpg',
        title: 'Travel by Trans-Australian Railway across Australia – in comfort – save days',
        artist: 'Commonwealth Railways (designer not recorded)',
        date: 'c. 1940',
        institution: 'Commonwealth Railways; image via Wikimedia Commons',
        medium: 'Colour lithograph poster',
        license: 'Public domain',
        licenseUrl: '',
        credit: 'Commonwealth Railways, c. 1940. Scanned from the original, via Wikimedia Commons.',
        caption:
          'The camel and the train share one frame, set against a white cut-out map of Australia: old desert and new timetable. The tilted black lettering and turquoise sky make a practical railway schedule feel like an invitation to the edge of the map.',
        alt: 'Against a turquoise sky and a white silhouette map of Australia, a cameleer in a slouch hat rides a camel while a green locomotive marked “To Perth” pulls red-and-cream carriages across the desert; bold black lettering tilts across the top and a black band at the bottom reads “in Comfort — save Days — Across Australia”.',
      },
      {
        key: 'lufthansa-ju52',
        source: 'commons',
        commonsTitle:
          'File:1936 circa Max Ullmann Plakat für die Deutsche Lufthansa, Junkers Ju 52 über einer Postkutsche.jpg',
        title: 'Deutsche Lufthansa: Junkers Ju 52 über einer Postkutsche',
        artist: 'Max Ullmann',
        date: '1936',
        institution: 'Private collection; image via plakatkontor.de and Wikimedia Commons',
        medium: 'Colour lithograph poster',
        license: 'Public domain',
        licenseUrl: '',
        credit: 'Max Ullmann, 1936. Reproduction via plakatkontor.de / Wikimedia Commons.',
        caption:
          'Max Ullmann stages the oldest contrast in travel advertising: the lumbering yellow stagecoach below, the trimotor above. The Ju 52 is not shown in motion so much as in command of the sky — and the swastika on its tail is a reminder that this new aerial glamour was also propaganda for the Nazi regime.',
        alt: 'A Junkers Ju 52 trimotor aeroplane flies above a yellow stagecoach and trotting horses, with dark blue lettering along the bottom reading Deutsche Lufthansa.',
      },
      {
        key: 'panam-japan',
        source: 'commons',
        commonsTitle: 'File:PanAm Japan Poster (19477934635).jpg',
        title: 'Japan via Pan Am',
        artist: 'Pan American World Airways (designer not recorded)',
        date: 'c. 1950s',
        institution: 'San Diego Air & Space Museum Archives, Don Thomas Collection; image via Wikimedia Commons',
        medium: 'Colour offset lithograph poster',
        license: 'Public domain',
        licenseUrl: '',
        credit:
          'Pan American World Airways, c. 1950s. San Diego Air & Space Museum Archives, Don Thomas Collection, via Wikimedia Commons.',
        caption:
          'After the war the romance moves from the machine to the face. Pan Am sells Japan through a portrait: a woman in a patterned kimono holding a tea bowl, with the airline’s name set in thin outlined capitals. The aircraft has disappeared entirely, and the poster is now a period document as much as an advertisement.',
        alt: 'A smiling Japanese woman in a cream-and-rust patterned kimono, her hair dressed with floral ornaments, holds a tea bowl against a muted sea-green background; white lettering at the left reads Japan via Pan Am.',
      },
    ],
  },
  {
    slug: 'art-deco-vs-art-nouveau-posters',
    assets: [
      {
        key: 'toorop-delftsche-slaolie',
        source: 'europeana',
        europeanaId: '/90402/RP_P_1912_2395',
        title: 'Affiche Delftsche Slaolie (Poster for Delft Salad Oil)',
        artist: 'Jan Toorop (1858–1928)',
        date: '1894',
        institution: 'Rijksmuseum, Amsterdam',
        medium: 'Colour lithograph',
        license: 'Public Domain Mark 1.0',
        licenseUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
        credit: 'Jan Toorop, 1894. Rijksmuseum, Amsterdam (RP-P-1912-2395), via Europeana.',
        caption:
          'So thoroughly did Toorop’s whiplash lines colonise Dutch visual culture that this advertisement for salad oil gave a whole national strain of Art Nouveau its nickname: the “salad-oil style”. The product is almost an afterthought; the line is the seduction.',
        alt: 'Two women with long, swirling hair and flowing robes fill the poster, drawn in black line and bright yellow on cream; one dresses a salad from a bottle of oil while the other raises a hand, and lettering at the top reads Delftsche Slaolie.',
      },
      {
        key: 'mucha-zodiaque',
        source: 'aic',
        aicId: 111986,
        title: 'Zodiaque (“La Plume”)',
        artist: 'Alphonse Mucha (1860–1939)',
        date: '1896–97',
        institution: 'Art Institute of Chicago (Mrs. Victor F. Lawson Collection)',
        medium: 'Colour lithograph from multiple stones on tan wove paper',
        license: 'Public domain (CC0 1.0)',
        licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
        credit: 'Alphonse Mucha, 1896–97. Art Institute of Chicago, Mrs. Victor F. Lawson Collection.',
        caption:
          'Every square centimetre is decorated, yet the eye always finds the same calm profile. Mucha’s halo of zodiac medallions and botanical borders is Art Nouveau’s “total design” instinct: a poster conceived as a stained-glass window for the street.',
        alt: 'A woman with long golden hair in profile wears an ornate jewelled headdress; behind her a circle of zodiac medallions is surrounded by curling botanical ornament in ochre, sage and rust, with La Plume lettering at the top.',
      },
      {
        key: 'salon-des-cent',
        source: 'europeana',
        europeanaId: '/90402/RP_P_1916_551',
        title: 'Salon des Cent, XXme Exposition du Salon des Cent, mars–avril 1896',
        artist: 'Alphonse Mucha (1860–1939)',
        date: '1896',
        institution: 'Rijksmuseum, Amsterdam',
        medium: 'Colour lithograph',
        license: 'Public Domain Mark 1.0',
        licenseUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
        credit: 'Alphonse Mucha, 1896. Rijksmuseum, Amsterdam (RP-P-1916-551), via Europeana.',
        caption:
          'Mucha’s poster for the twentieth Salon des Cent exhibition, held at the offices of La Plume on rue Bonaparte. A closed-eyed dreamer with a paintbrush and a fan is swallowed by her own olive-green hair; behind her a red panel and a ribbon of stars do the work of architecture. The human figure is absorbed into ornament until the two cannot be told apart.',
        alt: 'A woman with closed eyes rests her chin on her hand, her long olive-green hair curling around her, a white starry veil sweeping across her shoulder and a paintbrush and white fan in her other hand; a red panel behind her reads Salon, and green lettering below reads XXme Exposition du Salon des Cent (mars–avril 1896), Hall de la Plume, 31 rue Bonaparte, Paris.',
      },
      {
        key: 'secession-1904',
        source: 'europeana',
        europeanaId: '/2048429/item_ETP7SOX6LKBICNZQ3E3OIAHKI4ZYYBBO',
        title: 'XX. Ausstellung der Vereinigung bildender Künstler Österreichs Secession, März–Mai 1904',
        artist: 'Leopold Stolba (1863–1929); printed by Lithographische Anstalt Albert Berger, Vienna',
        date: '1904',
        institution: 'Museum für Kunst und Gewerbe Hamburg',
        medium: 'Colour lithograph',
        license: 'CC0 1.0',
        licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
        credit:
          'Leopold Stolba / Lithographische Anstalt Albert Berger, 1904. Museum für Kunst und Gewerbe Hamburg (EP2009.799), via Europeana.',
        caption:
          'Vienna, 1904: the Secessionists had already swapped the floral whiplash for the ruler and the compass. Stolba’s checkerboard halo and stacked, geometric type are not yet Art Deco, but the door to the 1920s is already open.',
        alt: 'A stylised pale face framed by a black-and-amber checkerboard halo sits above dense geometric lettering announcing the twentieth Secession exhibition, March to May 1904.',
      },
      {
        key: 'cunard-shoesmith',
        source: 'commons',
        commonsTitle: 'File:Kenneth Denton Shoesmith - Poster Cunard Line Europe-America.jpg',
        title: 'Cunard Line: Europe–America',
        artist: 'Kenneth Denton Shoesmith (1890–1939)',
        date: '1925',
        institution: 'Cunard Line; image via Wikimedia Commons',
        medium: 'Colour lithograph poster',
        license: 'Public domain',
        licenseUrl: '',
        credit: 'Kenneth Denton Shoesmith, 1925. Image via Wikimedia Commons.',
        caption:
          'The machine-age cathedral. A four-funnelled liner steams straight at us between canyon walls of dark skyscrapers, seen across the silhouette of a tugboat in a pink harbour. Shoesmith turns the crossing into an approach to a monumental city: Art Deco’s favourite mood, with luxury made monumental and speed made smooth.',
        alt: 'A huge four-funnelled Cunard liner steams head-on down a pink river between dark skyscrapers dotted with lit windows, while the black silhouette of a tugboat fills the foreground; lettering reads Cunard Line, Europe–America.',
      },
      {
        key: 'japan-fuji',
        source: 'commons',
        commonsTitle: 'File:1930s Japan Travel Poster - Fuji.jpg',
        title: 'Peerless Mt. Fuji (Japan Travel Poster)',
        artist: 'Japanese Government Railways / Board of Tourist Industry (designer not recorded)',
        date: '1930s',
        institution: 'Japanese Government Railways; image via Heritage Auctions and Wikimedia Commons',
        medium: 'Colour lithograph poster',
        license: 'Public domain',
        licenseUrl: '',
        credit: 'Japanese Government Railways, 1930s. Image via Heritage Auctions / Wikimedia Commons.',
        caption:
          'Art Deco travelled well because it could be simplified further. Here a Japanese government poster keeps the pine, the lake and the sacred mountain, but crops and flattens them into stacked bands of colour between geometric slabs of type: PEERLESS MT. FUJI above, JAPAN below.',
        alt: 'Snow-capped Mount Fuji rises beyond a turquoise lake, framed by a sculptural pine and green hills; “Peerless Mt. Fuji” sits in black capitals above and JAPAN appears in huge geometric letters over Japanese Government Railways below.',
      },
      {
        key: 'japan-yunoyama',
        source: 'commons',
        commonsTitle: 'File:1930s Japan Travel Poster - 05.jpg',
        title: 'Autumn: Red Leaves at Yunoyama Onsen',
        artist: 'Japanese Government Railways, Osaka and Nagoya Rail Agencies (designer not recorded)',
        date: '1930s',
        institution: 'Japanese Government Railways; image via Heritage Auctions and Wikimedia Commons',
        medium: 'Colour lithograph poster',
        license: 'Public domain',
        licenseUrl: '',
        credit: 'Japanese Government Railways, 1930s. Image via Heritage Auctions / Wikimedia Commons.',
        caption:
          'No bathers, no steam: just hillsides of vermilion and ochre maple, a little bridge, a distant peak and a title that behaves like a poster headline. Whether you file it under Art Deco, Japanese modernism or plain excellent graphic design, the operating principle is the same: compose with masses, not outlines.',
        alt: 'Hillsides of vermilion, orange and yellow autumn trees surround a small river, bridge and cluster of houses, with a dark peak in the distance; large golden Japanese characters stretch across a pale turquoise sky and a line of white text runs down the red slope at the right.',
      },
    ],
  },
  {
    slug: 'mid-century-modern-swiss-style-posters',
    assets: [
      {
        key: 'muller-brockmann-1957',
        source: 'commons',
        commonsTitle: 'File:Josef Müller-Brockmann 1957.jpg',
        title: 'Juni-Festwochen Zürich 1957',
        artist: 'Josef Müller-Brockmann (1914–1996)',
        date: '1957',
        institution: 'Juni-Festwochen Zürich; image via Wikimedia Commons',
        medium: 'Colour lithograph poster',
        license: 'Public domain',
        licenseUrl: '',
        credit: 'Josef Müller-Brockmann, 1957. Image via Wikimedia Commons.',
        caption:
          'A poster for a performance of Beethoven’s Ninth Symphony during Zurich’s June Festival Weeks, with no orchestra, no instrument and no portrait. Tall orange bands of unequal length hang from the top edge like organ pipes; the soloists’ names are set in lowercase sans serif inside the orange, aligned to the bands.',
        alt: 'Tall orange bands of different widths and lengths descend from the top edge onto a white field; black lowercase type inside the orange lists the soloists and “beethoven neunte sinfonie”, while concert details sit below on white under the title juni-festwochen zürich 1957.',
      },
      {
        key: 'twa-new-york',
        source: 'commons',
        commonsTitle:
          'File:TWA New York Travel Poster (1958). David Klein Full-Bleed Poster.jpg',
        title: 'New York: Fly TWA',
        artist: 'David Klein (1918–2005)',
        date: '1958',
        institution: 'Trans World Airlines; image via Heritage Auctions and Wikimedia Commons',
        medium: 'Colour offset lithograph poster',
        license: 'Public domain',
        licenseUrl: '',
        credit: 'David Klein, 1958. Image via Heritage Auctions / Wikimedia Commons.',
        caption:
          'Mid-century modern at its most theatrical. Beneath a small TWA jetliner, Klein’s Times Square becomes a canyon of neon: shards of yellow, cyan, pink and red, dotted light trails and snowflake sparkles on a black night. A full-bleed illustration that thinks in shape and rhythm rather than photographic realism.',
        alt: 'Against a black and indigo night sky, abstract Times Square signs are built from slanted rectangles and shards of yellow, cyan, pink, red and white with star-like sparkles and dotted light trails; a small TWA jetliner flies at the top above the words NEW YORK and FLY TWA.',
      },
      {
        key: 'tule-meiega',
        source: 'europeana',
        europeanaId: '/401/item_7B7XYOOQIO3A3IUEDIVFOJQNAJQHZIKU',
        title: 'Tule meiega! (Come with us!)',
        artist: 'Siima Škop (1920–2016)',
        date: '1959',
        institution: 'Art Museum of Estonia, Tallinn',
        medium: 'Colour poster design (81.5 × 59.2 cm)',
        license: 'CC0 1.0',
        licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
        credit: 'Siima Škop, 1959. Art Museum of Estonia, via Europeana.',
        caption:
          'Not every mid-century poster abandoned the human figure. Siima Škop’s design for a youth summer festival uses a cropped, reaching gesture and a flat green field, proving that warmth and graphic economy were never opposites.',
        alt: 'A smiling young woman with dark wavy hair in a grey dress scattered with yellow and orange petals reaches out her hand in a green meadow dotted with daisies, holding hands with someone at the left edge; white block letters at the top left read Noorsoo suvepäevad and sweeping purple script at the bottom reads Tule meiega!',
      },
      {
        key: 'american-over-the-world',
        source: 'commons',
        commonsTitle:
          'File:American Airlines Over The World poster by Edward McKnight Kauffer (1947).jpg',
        title: 'American Airlines: Over the World',
        artist: 'Edward McKnight Kauffer (1890–1954)',
        date: '1947',
        institution: 'American Airlines; Cooper Hewitt, Smithsonian Design Museum; image via Wikimedia Commons',
        medium: 'Colour offset lithograph poster',
        license: 'Public domain',
        licenseUrl: '',
        credit:
          'Edward McKnight Kauffer, 1947. Cooper Hewitt, Smithsonian Design Museum, via Wikimedia Commons.',
        caption:
          'Kauffer, the great bridge between interwar modernism and postwar American advertising, makes a single eagle carry the whole globe. The lettering tilts on a shared diagonal, but the drawing remains generously illustrative.',
        alt: 'On a cream background, a large blue eagle spreads its wings above a dark globe and a yellow “AA”, while orange, yellow and navy lettering tilts around it: American Airlines – Over the World.',
      },
      {
        key: 'hofmann-form-farbe',
        source: 'commons',
        commonsTitle: 'File:Form Farbe Gewerbemuseum Winterthur 1951.jpg',
        title: 'Form & Farbe, Gewerbemuseum Winterthur',
        artist: 'Armin Hofmann (1920–2020)',
        date: '1951',
        institution: 'Museum für Gestaltung Zürich, poster collection; image via Wikimedia Commons',
        medium: 'Colour lithograph poster',
        license: 'Public domain',
        licenseUrl: '',
        credit: 'Armin Hofmann, 1951. Museum für Gestaltung Zürich, via Wikimedia Commons.',
        caption:
          'Hofmann’s title is the design: Form (form) in cool grey, Farbe (colour) in acid yellow, the ampersand doing the work of a hinge. Small white details above are set like a caption in a scientific plate.',
        alt: 'On a black ground, enormous condensed sans-serif letters spell Form & Farbe, with Form in grey overlapping the yellow ampersand and Farbe; small grey exhibition details sit at the top.',
      },
      {
        key: 'muller-brockmann-musica-viva',
        source: 'commons',
        commonsTitle: 'File:Musica Viva. Müller-Brockmann.jpg',
        title: 'Musica Viva',
        artist: 'Josef Müller-Brockmann (1914–1996)',
        date: '1959',
        institution: 'Tonhalle Zürich / Musica Viva concert series; image via Wikimedia Commons',
        medium: 'Colour lithograph poster',
        license: 'Public domain',
        licenseUrl: '',
        credit: 'Josef Müller-Brockmann, 1959. Image via Wikimedia Commons.',
        caption:
          'A tilted white sheet floats on a grey-lavender ground, scattered with tiny squares and diamonds in yellow, red, blue and black — some paired, some alone, like notes or spatial markers — while the concert details run diagonally along the lower-left margin. Musical structure translated into geometry; one can almost read the programme off the page.',
        alt: 'A large off-white square, tilted like a page on a music stand, floats on a grey-lavender field; small squares and diamonds in yellow, red, blue and black are scattered across it, and black programme text runs diagonally along the lower left, including the words musica viva and tonhalle-gesellschaft zürich.',
      },
      {
        key: 'hofmann-japan-1959',
        source: 'commons',
        commonsTitle:
          'File:1959 - Gewerbemuseum Basel - Alte und neue Formen in Japan.jpg',
        title: 'Alte und neue Formen in Japan, Gewerbemuseum Basel',
        artist: 'Armin Hofmann (1920–2020)',
        date: '1959',
        institution: 'Gewerbemuseum Basel; image via eMuseum and Wikimedia Commons',
        medium: 'Colour lithograph poster',
        license: 'Public domain',
        licenseUrl: '',
        credit: 'Armin Hofmann, 1959. Image via eMuseum / Wikimedia Commons.',
        caption:
          'A single tilted square of black, ruled with thick golden-yellow lines and sitting on a yellow field, reads at once as a sliding shoji panel, a window frame and a lesson in dynamic balance. Nothing is symmetrical; everything holds.',
        alt: 'A large tilted black square, divided into panels by thick golden-yellow lines, dominates the upper part of a yellow poster; black lettering at the lower left reads Alte und neue Formen in Japan, with dates and Gewerbemuseum Basel beside it.',
      },
    ],
  },
  {
    slug: 'lithography-early-advertising-art',
    assets: [
      {
        key: 'lautrec-moulin-rouge',
        source: 'aic',
        aicId: 82287,
        title: 'Moulin Rouge, La Goulue',
        artist: 'Henri de Toulouse-Lautrec (1864–1901)',
        date: '1891',
        institution: 'Art Institute of Chicago (Mr. and Mrs. Carter H. Harrison Collection)',
        medium: 'Colour lithograph on tan wove paper',
        license: 'Public domain (CC0 1.0)',
        licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
        credit:
          'Henri de Toulouse-Lautrec, 1891. Art Institute of Chicago, Mr. and Mrs. Carter H. Harrison Collection.',
        caption:
          'Lautrec’s first lithograph poster and still the loudest: repeated red MOULIN ROUGE lettering, a row of top-hatted silhouettes, and the dancer La Goulue with Valentin le Désossé reduced to a grey-green shadow. Flat colour does the shouting; the crayon does the wit.',
        alt: 'A poster in yellow, red and black: the dancer La Goulue, in a polka-dot top and white petticoat, dances in front of a row of black top-hatted silhouettes, while the grey-green figure of Valentin le Désossé looms in the foreground; red lettering repeats Moulin Rouge.',
      },
      {
        key: 'lautrec-aristide-bruant',
        source: 'aic',
        aicId: 13598,
        title: 'Aristide Bruant',
        artist: 'Henri de Toulouse-Lautrec (1864–1901)',
        date: '1893',
        institution: 'Art Institute of Chicago (Robert Forsyth Collection)',
        medium: 'Colour lithograph poster on tan wove paper',
        license: 'Public domain (CC0 1.0)',
        licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
        credit: 'Henri de Toulouse-Lautrec, 1893. Art Institute of Chicago, Robert Forsyth Collection.',
        caption:
          'A portrait with no face: Bruant is all black cloak, wide hat and boots, his back turned to us. Orange lettering does the rest. Nothing here needs more than a handful of stones.',
        alt: 'A man seen from behind in a black cape, wide-brimmed black hat and tall boots strides across a tan ground; bright orange lettering at the right reads Tous les soirs Bruant au Mirliton, Bock 13 Sous.',
      },
      {
        key: 'lautrec-revue-blanche',
        source: 'aic',
        aicId: 13606,
        title: 'La revue blanche',
        artist: 'Henri de Toulouse-Lautrec (1864–1901)',
        date: '1895',
        institution: 'Art Institute of Chicago (Clarence Buckingham Collection)',
        medium: 'Colour lithograph on tan wove paper',
        license: 'Public domain (CC0 1.0)',
        licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
        credit: 'Henri de Toulouse-Lautrec, 1895. Art Institute of Chicago, Clarence Buckingham Collection.',
        caption:
          'By 1895 Lautrec could make a poster out of almost nothing: a fur-trimmed coat, a spotted green dress, a feathered hat and a muff, suspended on bare paper. The spatter of the lithographic crayon gives the fur its life.',
        alt: 'A fashionable woman in a dark green dress with red dots and a voluminous fur-trimmed coat stands in profile, wearing a large hat crowned with black feathers and holding a muff; red lettering at the upper right reads La revue blanche.',
      },
      {
        key: 'cheret-jardin-de-paris',
        source: 'europeana',
        europeanaId: '/90402/RP_P_1912_2486',
        title: 'Champs-Élysées. Jardin de Paris',
        artist: 'Jules Chéret (1836–1932)',
        date: '1890',
        institution: 'Rijksmuseum, Amsterdam',
        medium: 'Colour lithograph',
        license: 'Public Domain Mark 1.0',
        licenseUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
        credit: 'Jules Chéret, 1890. Rijksmuseum, Amsterdam (RP-P-1912-2486), via Europeana.',
        caption:
          'Chéret’s “chérettes” — dancing, laughing women in weightless dresses — made the Paris street a stage. He treated colour as light: red fireworks, a blue night, a white whirl of fabric, printed from a handful of stones.',
        alt: 'Against a vermilion ground, a dancer in a pale yellow dress and a flower-trimmed white hat raises one arm and holds a dark fan; fireworks and a crowd of revellers fill the background, and lettering reads Champs-Élysées, Jardin de Paris, Spectacle-Concert, Fête de Nuit, Bal.',
      },
      {
        key: 'cheret-pantomimes',
        source: 'europeana',
        europeanaId: '/90402/RP_P_1912_2482',
        title: 'Pantomimes lumineuses, Théâtre Optique, Musée Grévin',
        artist: 'Jules Chéret (1836–1932)',
        date: '1892',
        institution: 'Rijksmuseum, Amsterdam',
        medium: 'Colour lithograph',
        license: 'Public Domain Mark 1.0',
        licenseUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
        credit: 'Jules Chéret, 1892. Rijksmuseum, Amsterdam (RP-P-1912-2482), via Europeana.',
        caption:
          'An advertisement for Émile Reynaud’s Théâtre Optique, where animated “pantomimes lumineuses” were projected to music years before the cinema. Chéret’s poster sells the same promise as the invention behind it: light, movement and pure delight in colour.',
        alt: 'A smiling young dancer in a yellow dress holds out her skirt against a flat blue and orange-red background, with pale puppet-like figures behind her; lettering reads Musée Grévin, Pantomimes lumineuses, Théâtre Optique, E. Reynaud.',
      },
      {
        key: 'jugend-1896',
        source: 'europeana',
        europeanaId: '/90402/RP_P_2015_26_2065',
        title: 'Affiche voor het tijdschrift Jugend (Poster for the magazine Jugend)',
        artist: 'Artist not recorded in the museum record',
        date: '1896',
        institution: 'Rijksmuseum, Amsterdam',
        medium: 'Colour lithograph',
        license: 'Public Domain Mark 1.0',
        licenseUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
        credit:
          'Poster for the Munich magazine Jugend, 1896. Rijksmuseum, Amsterdam (RP-P-2015-26-2065), via Europeana.',
        caption:
          'The Munich magazine Jugend gave its name to a whole movement — Jugendstil — and its poster shows how far lithography had carried the illustrated periodical: two women in green dresses sweep through a flat meadow, hauling a bald black-clad figure between them beneath one even sky.',
        alt: 'Two young women in flowing olive-green dresses with reddish hair dance across a green meadow, pulling along a bald man dressed in black; the word JUGEND stretches across a muted teal sky in huge cream letters, with red and black publisher details below.',
      },
      {
        key: 'caspari-litho-stones',
        source: 'commons',
        commonsTitle:
          'File:Die Himmelsleiter, Steindruckplatten des Adventskalenders Gertrud Caspari (1).jpg',
        title: 'Die Himmelsleiter: lithographic stone plates for an Advent calendar',
        artist: 'Gertrud Caspari (1873–1948)',
        date: 'Undated (early 20th century)',
        institution: 'Kollektion Kuhn; image via Wikimedia Commons',
        medium: 'Lithographic limestone plates',
        license: 'Public domain',
        licenseUrl: '',
        credit:
          'Gertrud Caspari, lithographic stone plates for Die Himmelsleiter. Kollektion Kuhn, via Wikimedia Commons.',
        caption:
          'The hidden half of every lithograph: stone. Three limestone plates for Gertrud Caspari’s Advent calendar Die Himmelsleiter, drawn in reverse and still carrying traces of ink — tiny figures, numbered windows, a scene of clouds — beside a carved ornamental panel. Each stone would print one colour or line layer.',
        alt: 'Three cream-coloured lithographic stone plates with fine line drawings — small figures, an arched cloud scene marked 24, and a stairway — lean against a wall beside a tall carved wooden panel decorated with flowers and leaves.',
      },
    ],
  },
];

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

function loadDotEnv(file) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const equals = trimmed.indexOf('=');
    if (equals === -1) continue;
    const key = trimmed.slice(0, equals).trim();
    let value = trimmed.slice(equals + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function flatten(value) {
  if (value == null) return [];
  if (typeof value === 'string' || typeof value === 'number') return [String(value)];
  if (Array.isArray(value)) return value.flatMap(flatten);
  if (typeof value === 'object') {
    if ('def' in value) return flatten(value.def);
    return Object.values(value).flatMap(flatten);
  }
  return [];
}

function clean(value) {
  return String(value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function firstUrl(value) {
  return flatten(value).find((entry) => /^https?:\/\//i.test(entry)) ?? '';
}

function rightsLabel(url) {
  const value = String(url ?? '').toLowerCase();
  if (value.includes('publicdomain/zero')) return 'CC0 1.0';
  if (value.includes('publicdomain/mark')) return 'Public Domain Mark 1.0';
  const cc = value.match(/licenses\/(by(?:-sa|-nc|-nd)?)\/(\d\.\d)/);
  if (cc) return `CC ${cc[1].toUpperCase()} ${cc[2]}`;
  return value || 'Unknown';
}

function europeanaThumbnailUrl(uri) {
  return `https://api.europeana.eu/thumbnail/v2/url.json?uri=${encodeURIComponent(uri)}&type=IMAGE`;
}

/* -------------------------------------------------------------------------- */
/* Source resolvers                                                            */
/* -------------------------------------------------------------------------- */

async function resolveEuropeana(asset) {
  const key = process.env.EUROPEANA_API_KEY?.trim() || 'api2demo';
  const endpoint = `https://api.europeana.eu/record/v2${asset.europeanaId}.json?wskey=${key}`;
  const response = await fetch(endpoint, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Europeana record API returned ${response.status}`);
  const payload = await response.json();
  const object = payload.object;
  if (!object) throw new Error('Europeana record has no object payload');

  const proxies = object.proxies ?? [];
  const provider = proxies.find((proxy) => proxy.europeanaProxy === false) ?? proxies[0] ?? {};
  const aggregation = (object.aggregations ?? [])[0] ?? {};
  const shownBy = firstUrl(aggregation.edmIsShownBy);
  if (!shownBy) throw new Error('Europeana record has no edmIsShownBy image');

  const landing =
    firstUrl(object.europeanaAggregation?.edmLandingPage) ||
    `https://www.europeana.eu/en/item${asset.europeanaId}`;
  const museumPage = firstUrl(aggregation.edmIsShownAt);
  const rights = firstUrl(aggregation.edmRights);

  // Some provider repositories (e.g. muis.ee) reject direct hot-linking with a 403.
  // The Europeana thumbnail service proxies those originals as JPEGs.
  const needsThumbnailProxy = /(^|\.)muis\.ee$/i.test(new URL(shownBy).hostname);
  const imageUrl = needsThumbnailProxy ? europeanaThumbnailUrl(shownBy) : shownBy;

  const apiLicense = rightsLabel(rights);
  if (apiLicense !== asset.license) {
    console.warn(`    ! licence mismatch: API says "${apiLicense}", manifest says "${asset.license}"`);
  }

  // Link "source" to the holding institution's own record when it resolves,
  // keeping the Europeana item page as the API record link. The Estonian
  // museums portal blocks automated link checks, so Europeana is the safer link.
  const museumSource = museumPage && !/muis\.ee/i.test(museumPage) ? museumPage : '';

  return {
    imageUrl,
    originalImageUrl: shownBy,
    usedThumbnail: needsThumbnailProxy,
    sourceUrl: asset.sourceUrl || museumSource || landing,
    recordUrl: landing,
    api: {
      title: clean(flatten(provider.dcTitle)[0]),
      creator: clean(flatten(provider.dcCreator)[0]),
      date: clean(flatten(provider.dcDate)[0]),
      rights: apiLicense,
      museumPage,
    },
  };
}

async function resolveAic(asset) {
  const fields =
    'id,title,image_id,date_display,artist_title,medium_display,is_public_domain,credit_line';
  const response = await fetch(
    `https://api.artic.edu/api/v1/artworks/${asset.aicId}?fields=${fields}`,
    { headers: AIC_HEADERS },
  );
  if (!response.ok) throw new Error(`Art Institute of Chicago API returned ${response.status}`);
  const payload = await response.json();
  const data = payload.data;
  if (!data?.image_id) throw new Error(`AIC artwork ${asset.aicId} has no image_id`);
  if (data.is_public_domain !== true) {
    throw new Error(`AIC artwork ${asset.aicId} is not flagged as public domain`);
  }
  return {
    // AIC's IIIF server enforces an allowlist of sizes: 1200 px is permitted, 1400 px is not.
    imageUrl: `https://www.artic.edu/iiif/2/${data.image_id}/full/1200,/0/default.jpg`,
    originalImageUrl: '',
    usedThumbnail: false,
    // The IIIF image server rejects requests without the documented AIC user agent.
    headers: AIC_HEADERS,
    sourceUrl: `https://www.artic.edu/artworks/${asset.aicId}`,
    recordUrl: `https://www.artic.edu/artworks/${asset.aicId}`,
    api: {
      title: clean(data.title),
      creator: clean(data.artist_title),
      date: clean(data.date_display),
      rights: data.is_public_domain ? 'Public domain' : 'All rights reserved',
    },
  };
}

async function resolveCommons(asset) {
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.search = new URLSearchParams({
    format: 'json',
    action: 'query',
    titles: asset.commonsTitle,
    prop: 'imageinfo',
    iiprop: 'url|size|extmetadata',
    iiurlwidth: String(COMMONS_WIDTH),
  });

  let payload;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const response = await fetch(url, { headers: { 'User-Agent': UA } });
    payload = await response.json();
    if (!payload.error) break;
    if (attempt === 4) throw new Error(`Commons API error: ${payload.error.code}`);
    await sleep(2500 * attempt);
  }

  const page = Object.values(payload.query?.pages ?? {})[0];
  const info = page?.imageinfo?.[0];
  if (!info) throw new Error(`Commons file not found: ${asset.commonsTitle}`);

  const metadata = info.extmetadata ?? {};
  const apiLicense = clean(metadata.LicenseShortName?.value) || 'Unknown';
  const apiLicenseUrl = clean(metadata.LicenseUrl?.value);
  const manifestsPublicDomain = /public domain/i.test(asset.license);
  const apiIsPublicDomain = /public domain/i.test(apiLicense);
  if (manifestsPublicDomain !== apiIsPublicDomain) {
    console.warn(`    ! licence mismatch: Commons says "${apiLicense}", manifest says "${asset.license}"`);
  }

  // `thumburl` may point at upload.wikimedia.org or thumb.wikimedia.org and carries
  // tracking query parameters; strip them and request a real thumbnail when possible.
  const thumbUrl = new URL(info.thumburl || info.url);
  thumbUrl.search = '';
  thumbUrl.hash = '';

  return {
    imageUrl: thumbUrl.toString(),
    originalImageUrl: info.url,
    usedThumbnail: false,
    sourceUrl: info.descriptionurl,
    recordUrl: info.descriptionurl,
    api: {
      title: clean(page.title),
      creator: clean(metadata.Artist?.value),
      date: clean(metadata.DateTimeOriginal?.value),
      rights: apiLicense,
      licenseUrl: apiLicenseUrl,
    },
  };
}

function resolveAsset(asset) {
  if (asset.source === 'europeana') return resolveEuropeana(asset);
  if (asset.source === 'aic') return resolveAic(asset);
  if (asset.source === 'commons') return resolveCommons(asset);
  throw new Error(`Unknown source "${asset.source}"`);
}

/* -------------------------------------------------------------------------- */
/* Download + optimise                                                         */
/* -------------------------------------------------------------------------- */

async function fetchImage(url, label, extraHeaders = {}) {
  let lastError;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const response = await fetch(url, {
        redirect: 'follow',
        headers: {
          'User-Agent': UA,
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
          ...extraHeaders,
        },
      });
      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !contentType.toLowerCase().startsWith('image/')) {
        throw new Error(`HTTP ${response.status} (${contentType || 'no content-type'})`);
      }
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      lastError = error;
      if (attempt < 4) await sleep(1500 * attempt);
    }
  }
  throw new Error(`${label}: ${lastError?.message || 'download failed'}`);
}

async function optimise(buffer) {
  const output = await sharp(buffer)
    .rotate()
    .resize({ width: MAX_WIDTH, withoutEnlargement: true })
    .flatten({ background: '#f4efe6' })
    .jpeg({ quality: 84, mozjpeg: true })
    .toBuffer();
  const info = await sharp(output).metadata();
  return { output, width: info.width, height: info.height };
}

function buildRecord(asset, resolved, meta, publicPath) {
  const record = {
    key: asset.key,
    file: publicPath,
    width: meta.width,
    height: meta.height,
    title: asset.title,
    artist: asset.artist,
    date: asset.date,
    institution: asset.institution,
    medium: asset.medium,
    license: asset.license,
    licenseUrl: asset.licenseUrl,
    source: SOURCE_LABELS[asset.source],
    sourceUrl: resolved.sourceUrl,
    credit: asset.credit,
    caption: asset.caption,
    alt: asset.alt,
  };
  if (resolved.recordUrl && resolved.recordUrl !== resolved.sourceUrl) {
    record.recordUrl = resolved.recordUrl;
  }
  return record;
}

/* -------------------------------------------------------------------------- */
/* Main                                                                        */
/* -------------------------------------------------------------------------- */

async function main() {
  loadDotEnv(path.join(ROOT, '.env'));
  const output = { articles: {} };
  const stats = { downloaded: 0, cached: 0, failed: 0 };

  console.log('\nFetching curated blog poster assets…\n');

  for (const article of ARTICLES) {
    output.articles[article.slug] = {};
    mkdirSync(path.join(PUBLIC_BLOG_DIR, article.slug), { recursive: true });
    console.log(`${article.slug} (${article.assets.length} images)`);

    for (const asset of article.assets) {
      const publicPath = `/blog/${article.slug}/${asset.key}.jpg`;
      const outPath = path.join(PUBLIC_BLOG_DIR, article.slug, `${asset.key}.jpg`);

      try {
        const resolved = await resolveAsset(asset);

        if (!FORCE && existsSync(outPath)) {
          const info = await sharp(outPath).metadata();
          output.articles[article.slug][asset.key] = buildRecord(
            asset,
            resolved,
            { width: info.width, height: info.height },
            publicPath,
          );
          stats.cached += 1;
          console.log(`  = ${asset.key} · cached ${info.width}×${info.height} · ${asset.license}`);
        } else {
          let buffer;
          let usedFallback = resolved.usedThumbnail;
          try {
            buffer = await fetchImage(resolved.imageUrl, resolved.imageUrl, resolved.headers);
          } catch (error) {
            if (asset.source === 'europeana' && !resolved.usedThumbnail) {
              buffer = await fetchImage(
                europeanaThumbnailUrl(resolved.originalImageUrl),
                'Europeana thumbnail fallback',
              );
              usedFallback = true;
              console.warn(`    ↳ direct image failed (${error.message}); used Europeana thumbnail service`);
            } else {
              throw error;
            }
          }

          const { output: optimised, width, height } = await optimise(buffer);
          await writeFile(outPath, optimised);
          output.articles[article.slug][asset.key] = buildRecord(
            asset,
            { ...resolved, usedThumbnail: usedFallback },
            { width, height },
            publicPath,
          );
          stats.downloaded += 1;
          console.log(
            `  + ${asset.key} · ${width}×${height} · ${(optimised.length / 1024).toFixed(0)} KB · ${asset.license}${usedFallback ? ' · thumbnail service' : ''}`,
          );
          if (asset.source === 'commons') await sleep(1200);
          else await sleep(300);
        }
      } catch (error) {
        stats.failed += 1;
        console.error(`  ! ${asset.key}: ${error.message}`);
      }
    }
    console.log('');
  }

  await mkdir(path.dirname(OUTPUT_FILE), { recursive: true });
  writeFileSync(OUTPUT_FILE, `${JSON.stringify(output, null, 2)}\n`, 'utf8');

  const total = Object.values(output.articles).reduce(
    (sum, assets) => sum + Object.keys(assets).length,
    0,
  );
  console.log(
    `Wrote ${path.relative(ROOT, OUTPUT_FILE)} · ${total} assets recorded · ${stats.downloaded} downloaded · ${stats.cached} cached · ${stats.failed} failed`,
  );
  if (stats.failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`\nBlog asset fetch failed: ${error.message}\n`);
  process.exitCode = 1;
});
