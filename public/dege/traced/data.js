// Fictional project circles for Traced. Each city hosts two five-person groups.
window.tracedDirectory = (() => {
  const cities = [
    [
      'London',
      'Europe/London',
      'Iris Bell|Tariq Ali|Ada Cole|Ed Park|Ruth Hill|Joy Evans|Noah Shaw|Pia Shah|Alma Fox|Leo King',
    ],
    [
      'Nairobi',
      'Africa/Nairobi',
      'Amina Noor|Eric Otieno|Leah Kimani|Njeri Maina|Victor Kiptoo|Faith Mwangi|Juma Omar|Brian Kibet|Winnie Kariuki|Ian Kamau',
    ],
    [
      'Singapore',
      'Asia/Singapore',
      'Kai Lim|Priya Das|Grace Teo|Amir Tan|Ben Koh|Rina Lee|Asha Pillay|Ethan Goh|Nur Aziz|Zoe Chua',
    ],
    [
      'Toronto',
      'America/Toronto',
      'Maya Wong|Liam Gray|Malik Reid|Eve Chen|Dev Patel|Lena Roy|Ian Blake|Tess Chan|Ruby Singh|Theo Young',
    ],
    [
      'Berlin',
      'Europe/Berlin',
      'Lotte Wolf|Jonas Roth|Emre Kaya|Ava Klein|Otto Weber|Lea Braun|Elias Koch|Nils Berg|Ida Jung|Kim Vogel',
    ],
    [
      'Seoul',
      'Asia/Seoul',
      'Min Park|Jin Kim|Su Lee|Hana Cho|Jun Kang|Jae Moon|Sora Choi|Yuna Lim|Dae Shin|Ara Kwon',
    ],
    [
      'New York',
      'America/New_York',
      'Mae Brooks|Zain Ahmed|Jo Grant|Elliot Wu|Amal Khan|Ezra Hall|Sam Ross|Jules Banks|Rose Kim|Ty Moss',
    ],
    [
      'Cape Town',
      'Africa/Johannesburg',
      'Zola Dube|Anika Botha|Lebo Ndlovu|Pieter Nel|Neo Mokoena|Lila Jacobs|Sipho Zulu|Kay Adams|Ayo Smith|Nat Naidoo',
    ],
    [
      'Tokyo',
      'Asia/Tokyo',
      'Yuki Sato|Haru Ito|Nao Mori|Hina Kato|Sho Abe|Aya Kondo|Ren Aoki|Emi Wada|Kota Ono|Rin Suzuki',
    ],
    [
      'Melbourne',
      'Australia/Melbourne',
      'Owen Li|Amy Ellis|Kate Tan|Hugo Boyd|Zara West|Lily Nguyen|Dylan Cook|Beth Walsh|Toby Ward|Kira Tran',
    ],
    [
      'Mumbai',
      'Asia/Kolkata',
      'Ravi Rao|Simran Gill|Isha Mehta|Kabir Sen|Aditi Shah|Arjun Joshi|Anya Bose|Neel Desai|Leela Jain|Anil Kulkarni',
    ],
    [
      'Amsterdam',
      'Europe/Amsterdam',
      'Lars Visser|Esra Kaya|Sanne Post|Noor Bakker|Sem Bos|Daan Vos|Anne Kok|Bo Smit|Isa Prins|Teun Maas',
    ],
    [
      'Lagos',
      'Africa/Lagos',
      'Ade Bello|Bisi Obi|Tomi Adeyemi|Ada Okeke|Tolu Musa|Femi Eze|Chidi Okafor|Sade Lawal|Yemi Adeola|Kemi Ojo',
    ],
    [
      'Paris',
      'Europe/Paris',
      'Inès Blanc|Louis Petit|Yasmin Benali|Camille Roux|Jade Martin|Luc Moreau|Zoé Marchand|Léon Simon|Alice Mercier|Paul Dubois',
    ],
    [
      'São Paulo',
      'America/Sao_Paulo',
      'Lia Nunes|Caio Luz|Bia Rocha|João Lima|Davi Costa|Luiza Dias|Bruno Reis|Ana Lopes|Rui Silva|Raquel Alves',
    ],
    [
      'Vancouver',
      'America/Vancouver',
      'Cora Lee|Josh Snow|Elle Yang|Simon Yu|Drew Cox|Ivy Tse|Jas Kaur|Mika Lam|Ryan Wood|Quinn Chen',
    ],
    [
      'Dubai',
      'Asia/Dubai',
      'Omar Saad|Reem Ali|Noor Karim|Sara Nasser|Adil Aziz|Dana Malik|Zaid Amin|Ali Jaber|Lina Farah|Zahra Mir',
    ],
    [
      'Stockholm',
      'Europe/Stockholm',
      'Liv Lind|Elsa Dahl|Albin Holm|Axel Ek|Ellen Lund|Nora Nyberg|Edvin Sand|Olle Berg|Alva Borg|Erik Strand',
    ],
    [
      'Bangkok',
      'Asia/Bangkok',
      'Nok Saetang|Pat Kwan|Suda Mali|Krit Suk|Nida Chai|Anan Dee|May Phan|Pim Arun|Somchai Lek|Niran Yim',
    ],
    [
      'Chicago',
      'America/Chicago',
      'Harper Lane|Miles Reed|Eli James|Olive Davis|Mia Ford|Kai Moore|Gabe Nash|Avery Cook|Nina Hart|Max Lewis',
    ],
  ].map(([city, zone, names]) => ({ city, zone, names: names.split('|') }));

  // Each request leads to the next member’s offer, including the last back to the first.
  const circles = [
    [
      'a repair café',
      'a tool library',
      [
        [
          'Community organizer',
          'a workshop space',
          'Volunteer rotas and introductions to local clubs',
        ],
        ['Studio manager', 'a plan for broken equipment', 'A shared workshop on quiet evenings'],
        ['Repair coach', 'illustrated instructions', 'Hands-on repair classes for beginners'],
        ['Illustrator', 'a print sponsor', 'Step-by-step drawings for instruction sheets'],
        ['Printmaker', 'volunteers for opening day', 'A donated run of posters and handouts'],
      ],
    ],
    [
      'a farm shop',
      'a produce co-op',
      [
        ['Grower', 'a buyer for surplus fruit', 'A weekly harvest forecast'],
        ['Jam maker', 'reusable packaging', 'A kitchen that buys fruit in small batches'],
        ['Packaging designer', 'a return route for jars', 'A reusable glass container system'],
        ['Fleet planner', 'a demand forecast', 'Pickup routes that use empty delivery vans'],
        ['Data analyst', 'seasonal supply figures', 'Demand models for fresh food'],
      ],
    ],
    [
      'a payments API',
      'a billing tool',
      [
        ['Fintech founder', 'a first pilot customer', 'A walkthrough of our seed pitch'],
        ['Finance lead', 'a data export', 'A pilot with our accounts team'],
        ['Backend engineer', 'an API documentation review', 'A streaming CSV export'],
        ['Technical writer', 'a novice tester', 'An edit of the quickstart guide'],
        ['Junior developer', 'pitch practice', 'A recorded first attempt at setup'],
      ],
    ],
    [
      'a short film',
      'a nature documentary',
      [
        ['Film producer', 'a location scout', 'Festival submissions and release planning'],
        ['Location scout', 'a sound survey', 'Introductions to location owners'],
        ['Sound recordist', 'an editor for field tapes', 'Ambient sound tests on location'],
        ['Audio editor', 'an original score', 'A rough cut of field recordings'],
        ['Composer', 'festival contacts', 'A score for a ten-minute cut'],
      ],
    ],
    [
      'a housing co-op',
      'a library retrofit',
      [
        ['Architect', 'an energy audit', 'Floor plans and daylight studies'],
        [
          'Energy consultant',
          'a quote for reclaimed panels',
          'Heat loss estimates for older buildings',
        ],
        ['Materials broker', 'storage space', 'Prices for salvaged timber and panels'],
        ['Warehouse manager', 'a lifting crew', 'Short-term storage near the site'],
        ['Site supervisor', 'a revised floor plan', 'A crew for moving heavy materials'],
      ],
    ],
    [
      'a music app',
      'a language tutor',
      [
        ['Product designer', 'an accessibility review', 'A clickable onboarding prototype'],
        ['Accessibility lead', 'a keyboard demo', 'Screen reader testing and design feedback'],
        [
          'Frontend engineer',
          'shorter interface copy',
          'Keyboard controls for interactive lessons',
        ],
        ['UX writer', 'interviews with new users', 'Clearer labels for sign-up forms'],
        ['User researcher', 'a prototype to test', 'Interviews with first-time subscribers'],
      ],
    ],
    [
      'an art fair',
      'a photo exhibition',
      [
        ['Curator', 'local photographers', 'An introduction to small galleries'],
        ['Photographer', 'a framing partner', 'A series of street portraits'],
        ['Framer', 'a courier for large pieces', 'Custom frames for large prints'],
        ['Art handler', 'installation drawings', 'Transport for delicate work'],
        ['Exhibition designer', 'a gallery introduction', 'Scaled layouts for hanging artwork'],
      ],
    ],
    [
      'a bike share',
      'a shuttle service',
      [
        ['Transit planner', 'commuter interviews', 'A map of gaps in public transit'],
        ['Field researcher', 'a route to trial', 'Interviews with shift workers'],
        ['Route designer', 'a traffic model', 'A weekend test route'],
        ['Transport analyst', 'a set of traffic counts', 'A simulation of rush hour demand'],
        ['Civic volunteer', 'a map of underserved areas', 'Street counts from local volunteers'],
      ],
    ],
    [
      'a bookstore',
      'a poetry journal',
      [
        ['Editor', 'a translator', 'A manuscript review for new writers'],
        ['Translator', 'a small publisher', 'A bilingual reading and translation'],
        ['Publisher', 'a launch venue', 'Short print runs for emerging authors'],
        ['Bookshop owner', 'a host for readings', 'An evening slot in the shop'],
        ['Poet', 'editorial feedback', 'A reading and audience discussion'],
      ],
    ],
    [
      'a climbing club',
      'a running league',
      [
        ['Club founder', 'an introductory coach', 'A group of regular athletes'],
        ['Sports coach', 'a booking system', 'Intro sessions for complete beginners'],
        ['App developer', 'a sponsor for hosting', 'A mobile booking calendar'],
        ['Brand manager', 'an event photographer', 'A season of sponsorship'],
        [
          'Sports photographer',
          'athletes for a portrait series',
          'Action photos for a launch event',
        ],
      ],
    ],
    [
      'a learning platform',
      'a coding school',
      [
        ['Teacher', 'an interactive exercise', 'Classroom feedback on early lessons'],
        ['Game designer', 'a character artist', 'A playable puzzle about logic'],
        ['Animator', 'a voice actor', 'Animated characters for a tutorial'],
        ['Voice artist', 'a recording booth', 'Narration for short lessons'],
        ['Audio producer', 'feedback from teachers', 'A quiet studio for recording voiceovers'],
      ],
    ],
    [
      'a clothing swap',
      'a rental wardrobe',
      [
        ['Stylist', 'a tailor for alterations', 'Outfits for a lookbook'],
        ['Tailor', 'spare fabric', 'On-site fitting and alterations'],
        ['Textile designer', 'a wash test', 'Cotton offcuts and fabric samples'],
        ['Quality manager', 'a garment tracking tool', 'Durability and laundry tests'],
        ['Retail engineer', 'a styled photo shoot', 'A barcode system for borrowed clothes'],
      ],
    ],
    [
      'a supper club',
      'a street market',
      [
        ['Chef', 'a bread supplier', 'A seasonal tasting menu'],
        ['Baker', 'a wholesale flour contact', 'Fresh bread for opening night'],
        ['Miller', 'a stall at a market', 'A small-batch flour supply'],
        ['Market organizer', 'help selling advance tickets', 'A weekly stall near the entrance'],
        ['Events producer', 'a menu for prospective guests', 'A ticketing page and guest list'],
      ],
    ],
    [
      'a travel guide',
      'a walking tour',
      [
        ['Tour guide', 'a map illustrator', 'A guided walk through historic streets'],
        ['Cartographer', 'historic street photos', 'A pocket map with landmarks'],
        ['Archivist', 'a digitization partner', 'Access to a street photography collection'],
        ['Imaging specialist', 'a searchable index', 'High-resolution scans of old negatives'],
        ['Librarian', 'a local history walk', 'A searchable catalogue of place names'],
      ],
    ],
    [
      'a climate dashboard',
      'a flood map',
      [
        ['Climate scientist', 'a sensor network', 'Rainfall data and model assumptions'],
        ['Hardware engineer', 'a place to mount sensors', 'A prototype weather station'],
        ['Facilities lead', 'a live status display', 'Access to rooftop test sites'],
        ['Data designer', 'a reliable data feed', 'A readable live chart for residents'],
        ['Data engineer', 'historical rainfall records', 'An API for hourly measurements'],
      ],
    ],
    [
      'a startup accelerator',
      'a founder fellowship',
      [
        ['Program director', 'seed investors for demo day', 'A cohort of early founders'],
        [
          'Seed investor',
          'an operator to mentor founders',
          'Pitch feedback and investor introductions',
        ],
        ['B2B founder', 'a first sales hire', 'Mentoring on enterprise sales'],
        ['Recruiter', 'interview training', 'Introductions to experienced sales leads'],
        ['Sales coach', 'founders to test a workshop', 'Mock interviews for sales teams'],
      ],
    ],
    [
      'a furniture line',
      'a modular desk',
      [
        ['Industrial designer', 'a wood prototype', 'Sketches and measured drawings'],
        ['Woodworker', 'custom brackets', 'A full-size oak mockup'],
        ['Metalworker', 'a finish for outdoor use', 'Small batches of steel fittings'],
        ['Coatings chemist', 'samples for stress testing', 'Weatherproof finishes for steel'],
        ['Product engineer', 'dimensioned sketches', 'Test pieces and load measurements'],
      ],
    ],
    [
      'a podcast',
      'a public radio show',
      [
        ['Journalist', 'an interview producer', 'Original reporting on local businesses'],
        ['Podcast producer', 'a signature tune', 'Guest research and interview prep'],
        ['Musician', 'a live audience', 'An original opening theme'],
        ['Venue manager', 'a local media partner', 'A room for a live recording'],
        ['Radio host', 'a reported business story', 'An on-air feature for a new show'],
      ],
    ],
    [
      'a hotel pilot',
      'a guesthouse network',
      [
        ['Hospitality founder', 'a booking partner', 'An introduction to independent hotels'],
        ['Travel agent', 'a guest welcome kit', 'Reservations for small groups'],
        ['Service designer', 'feedback from front desk staff', 'A welcome guide for new arrivals'],
        ['Hotel manager', 'staff language training', 'A pilot with the night shift'],
        [
          'Language coach',
          'introductions to hoteliers',
          'Conversation practice for reception teams',
        ],
      ],
    ],
    [
      'a developer conference',
      'an AI meetup',
      [
        ['Community lead', 'a keynote speaker', 'Introductions to developer groups'],
        ['AI engineer', 'a demo dataset', 'A talk on evaluating search quality'],
        ['ML researcher', 'a cloud budget', 'A labelled dataset for search experiments'],
        ['Startup advisor', 'a demo video', 'Introductions to cloud sponsors'],
        ['Video editor', 'developer communities to interview', 'A short reel of product demos'],
      ],
    ],
  ];

  const people = [];
  const edges = [];
  circles.forEach(([first, second, roles], group) => {
    const start = people.length;
    [first, second].forEach((project, side) => {
      const { city, names } = cities[(group + side) % cities.length];
      const base = people.length;
      roles.forEach(([role, need, offer], seat) => {
        const i = people.length;
        people.push({
          name: names[side * roles.length + seat],
          city,
          role,
          lookingFor: `I’m working on ${project} and need ${need}.`,
          offers: offer + '.',
        });
        edges.push([i, base + ((seat + 1) % roles.length)]);
        if (side) {
          // A peer in the other city and a second source for this request.
          edges.push([i, start + seat], [i, start + ((seat + 1) % roles.length)]);
        }
      });
    });
  });
  // Project leads in the same city know each other.
  cities.forEach(({ city }) => {
    const leads = people.flatMap((p, i) => (p.city === city && i % 5 === 0 ? [i] : []));
    edges.push(leads);
  });
  return { people, edges, zones: Object.fromEntries(cities.map((c) => [c.city, c.zone])) };
})();
