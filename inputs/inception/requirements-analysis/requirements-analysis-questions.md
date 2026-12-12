# Requirements Analysis — Questions

Context: earlier stages settled the problem, the MVP journey, the screens and the team practices. These questions close the gaps that requirements need to be testable. Some were flagged at the mockup review: the invitation channel choice, approver access, what happens after "Can't go", and what triggers matching. Time available is about 15-20 hours.

---

## Q1. [Product owner] What starts an automatic matching round

You chose automatic matching with no button. Something has to trigger it.

A. When enough people are waiting (for example at least 6 with complete profiles)
B. On a timer (for example every 2 minutes during the demo)
C. Every time someone completes a profile
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q2. [Product owner] How groups are formed

The profile holds interests and goals, communication style, and practical constraints (time, budget, location). How should the matching use them?

A. Hard filters first (free time, budget and city must overlap), then Claude groups people by interests and communication style and writes the "why we matched you" reason
B. A simple score (shared interests + overlapping constraints), with Claude only writing the reason
C. Claude decides everything from the full profiles
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q3. [Product owner] Which constraints must match within a group

Your notes name cost and time as the reasons people skip events. Which constraints must everyone in a group share?

A. Free time, budget and city must all overlap
B. Free time and city must overlap; budget is a preference
C. All are preferences, none strict
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q4. [Product owner] What a Muse / Dots agent shares with us

When a person's own agent connects to our server, how does it hand over what it knows?

A. Our server asks it the same questions our own agent asks, and it answers on the person's behalf
B. It sends a free-text description of the person, and Claude turns that into a profile
C. Both: a free-text description first, then our server asks follow-up questions for anything missing
D. Not yet defined
X. Other (please specify)

[Answer]: C

## Q5. [Product owner] How people sign in

A. Email magic link (a sign-in link sent by email)
B. Email and password
C. Demo-light: type a name and email, no verification
D. Google sign-in
X. Other (please specify)

[Answer]: C

## Q6. [Product owner] Who can open the approver screen

The mockup review noted that the "I approve meetings" link is open to anyone.

A. Only one or a few approver accounts set by the team in configuration
B. Anyone who enters a shared approver code
C. Open for the demo
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q7. [Product owner] Where a participant picks their invitation channel

The mockup review noted that no screen lets a participant choose in-app, email or through-their-agent.

A. Our agent (or their own agent) asks at the end of the profile conversation
B. A setting on the waiting / profile screen
C. Everyone gets in-app; other channels only if time allows, with the choice added then
D. Not yet defined
X. Other (please specify)

[Answer]: B

## Q8. [Product owner] What happens after "Can't go"

A. The person goes back into the pool for the next round; the group meets without them
B. It is only recorded, for the attendance numbers
C. No decline button: only "I'll be there"
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q9. [Product owner] City for the demo

The data kit's people live in several Spanish cities (for example Sevilla and Madrid). Groups need a shared place.

A. One city only for the demo (please say which)
B. Several cities; people are only grouped within their own city
C. City doesn't matter for the demo
D. Not yet defined
X. Other (please specify)

[Answer]: B

## Q10. [Product owner] The venue list

The approver picks a venue from a fixed list we prepare.

A. 3-5 made-up venues with a host name each, in the demo city
B. Real venues the team knows (please name them)
C. A mix: real venue names with a made-up host
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q11. [Product owner] How many simulated people in the pool

The matching needs a crowd to show that nobody is left out.

A. All 200 people from the kit
B. A subset of about 30-50 from the kit
C. Kit subset plus some synthetic people made for specific demo moments
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q12. [Product owner] How an approver proves who they are

In Q5 you chose demo-light sign-in (name and email, no check), and in Q6 that only configured approver accounts can open the approver screen. Without a check, anyone who types an approver's email gets in. Is that acceptable?

A. Approvers also enter a password set by the team in configuration
B. Matching the configured approver email is enough for the demo
C. Approvers use a separate secret link instead of signing in
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q13. [Product owner] Cities with too few people, and venues per city

In Q9 you chose several cities, with people grouped only within their own city. In Q3 time, budget and city must all overlap, and groups need at least 3 people (scope). The kit's 200 people (Q11) are spread over 30 cities: Madrid 48, Barcelona 28, Valencia 22, Sevilla 16, Bilbao 12, Malaga 9, Granada 8, Zaragoza 7. The other 22 cities have 5 or fewer people each, and 9 have only 1. Those people can never be grouped under a strict city rule, which breaks "nobody is left out". In Q10 the 3-5 venues were planned for one city. What should happen?

A. The demo pool uses only the biggest cities (e.g. the top 4: Madrid, Barcelona, Valencia, Sevilla, 114 people), with 3-5 made-up venues in each
B. All 200 stay. In a city that is too small, people see "We're gathering people in your city" and are not counted against "nobody left out". Venues only in the big cities
C. All 200 stay. People in small cities are matched into the nearest big city's groups. Venues only in the big cities
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Consolidated Summary Confirmation

- Matching starts automatically when enough people with complete profiles are waiting, for example at least 6 (Q1)
- Grouping: hard filters first (free time, budget and city must all overlap), then Claude groups by interests and communication style and writes a "why we matched you" reason for each group (Q2, Q3)
- Muse/Dots hand-over: the agent sends a free-text description, Claude turns it into a profile, and our server asks follow-up questions for anything missing (Q4)
- Sign-in: demo-light, name and email with no check (Q5). The approver screen is open only to approver accounts set in configuration, which also need a password set by the team (Q6, Q12)
- Invitation channel: chosen by the participant as a setting on the waiting / profile screen (Q7)
- "Can't go": the person goes back into the pool for the next round; the group meets without them (Q8)
- Cities and pool: the demo pool is the kit's people in the 4 biggest cities, Madrid, Barcelona, Valencia and Sevilla (114 people). People are grouped only within their own city, and each city has 3-5 made-up venues with a host each (Q9, Q10, Q11, Q13)

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct
