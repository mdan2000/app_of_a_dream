# Scope Definition — Questions

Context: the approved intent statement and feasibility work say this is a 48-hour demo, built by 2-3 TypeScript developers with Claude. A real Muse/Dots connection through our own MCP server is a must, and sponsors and revenue appear in the pitch only. These questions draw the MVP line.

---

## Q1. [Product owner] Steps of the flow that must work in the demo

Your original notes describe this flow: sign in, connect your agent, wait while agents talk, get invited, go to the meeting, give feedback. Which steps must actually work (not only be shown on slides) in the 48-hour demo? (select all that apply)

A. Sign in and connect an agent (Muse/Dots through our server, or our own agent) so a profile is built
B. Group matching that places everyone in a group
C. A meeting ticket is created, a person approves it, a venue host is assigned, and participants are invited
D. Post-meeting satisfaction feedback
X. Other (please specify)

[Answer]: A, B, C

## Q2. [Product owner] What the agent shares about each person

Matching can only be as good as what the agents share. Your notes say to connect people by interests and by their ability to communicate, the first time and after. They also name cost and time as reasons people skip events. What must a profile hold for the MVP? (select all that apply)

A. Interests and goals: what connections they are looking for, what they can help others with
B. Communication style: how comfortable they are meeting strangers, introvert/extrovert, preferred group size
C. Practical constraints: when they are free, how much they can spend, where they are
D. All of the above
X. Other (please specify)

[Answer]: A, B, C, D

## Q3. [Product owner] Group size

How many people should be in one matched group / meeting?

A. 3-4 people
B. 5-8 people
C. 8-15 people
D. Not yet defined
X. Other (please specify)

[Answer]: X. Depends on the group needs

## Q4. [Product owner] Rule so that nobody is left unmatched

Matching coverage (nobody left out) is a success metric. When someone doesn't fit any group well, what should happen?

A. Put them in the best-fitting group anyway, letting the group grow by one
B. Gather the leftovers into a broader, open meetup
C. They wait for the next matching round, with a guarantee of a group within a set number of rounds
D. Not yet defined
X. Other (please specify)

[Answer]: X. Check another rounds and after that best-fit + 1

## Q5. [Product owner] Venues and hosts in the MVP

Venue hosts and offline organizers are stakeholders the first version serves. How do they appear in the MVP?

A. A fixed list of venues/hosts we prepare; the person approving the ticket picks one
B. Hosts sign up themselves and offer places and time slots in their own screen
C. The approver types the venue in freely; no host records
D. Not yet defined
X. Other (please specify)

[Answer]: D

## Q6. [Product owner] How participants receive the invitation

How does a matched person learn about their meeting?

A. In the app / web page only
B. By email
C. Through their own agent (Muse/Dots tells them)
D. Not yet defined
X. Other (please specify)

[Answer]: D

## Q7. [Product owner] Order of building

What should the team build first in the 48 hours?

A. Risk first: prove the Muse/Dots connection before anything else
B. Value first: build the full flow with our own agent while one person works on the Muse/Dots connection in parallel
C. Dependency first: data and matching first, then the screens and connections
D. Not yet defined
X. Other (please specify)

[Answer]: B

## Q8. [Product owner] Cut-off for the real agent connection

At Feasibility you left open what happens if the real Muse/Dots connection doesn't work in time. Scope needs a point to switch plans so the demo isn't put at risk. When should that be, and what happens then?

A. At hour 24, switch the demo to our own agent (or Claude with our server) and present Muse/Dots as next step
B. At hour 36, same switch
C. No cut-off: keep going until it works
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q9. [Product owner] Limits on group size

In Q3 you said group size depends on the group's needs. Matching still needs limits to work within. What are the smallest and largest groups allowed?

A. Minimum 3, maximum 6
B. Minimum 4, maximum 10
C. Minimum 3, maximum 15
D. Not yet defined: the matching proposes a size, within reason
X. Other (please specify)

[Answer]: C

## Q10. [Product owner] How many extra rounds before "best fit + 1"

In Q4 you said an unmatched person is checked again in later matching rounds, and after that joins the best-fitting group. How many extra rounds before the fallback? (In the demo, a "round" can be a run triggered by hand.)

A. 1 extra round
B. 2 extra rounds
C. 3 extra rounds
D. Not yet defined
X. Other (please specify)

[Answer]: B

## Q11. [Product owner] Venue in the approval step

In Q1 you said the ticket → approve → invite step must really work, and that step includes assigning a venue host. In Q5 you left venue handling open. What is the least the demo needs?

A. A small fixed list of venues/hosts we prepare; the approver picks one
B. The approver types the venue and host in freely
C. No venue in the demo: approval and invitation only; venue shown on slides
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q12. [Product owner] Invitation in the demo

Q1 also requires participants to be invited, but Q6 left the channel open. What is the least the demo needs?

A. The invitation appears on the participant's page in the app
B. An invitation email is sent
C. The participant's agent (Muse/Dots, or our agent) delivers it
D. Not yet defined
X. Other (please specify)

[Answer]: X. preferable method. can be all

## Consolidated Summary Confirmation

- Must work in the demo: sign in and connect an agent to build a profile; group matching; meeting ticket created, approved by a person, venue host assigned, participants invited (Q1). Post-meeting feedback is not in the must-work set (Q1)
- Profile holds interests and goals, communication style, and practical constraints (time, budget, location) (Q2)
- Group size fits the group's needs, between 3 and 15 people (Q3, Q9)
- Nobody left out: an unmatched person is retried in 2 more rounds, then joins the best-fitting group as +1 (Q4, Q10)
- Venues: a small fixed list of venues/hosts we prepare; the approver picks one (Q5, Q11)
- Invitation: each participant gets it by their preferred channel (in the app, email, or through their agent); all three are allowed (Q6, Q12)
- Build order: value first, meaning the full flow with our own agent, while one person works on the Muse/Dots connection in parallel (Q7)
- Cut-off: at hour 24, if Muse/Dots isn't working, the demo switches to our own agent (or Claude with our server) and Muse/Dots becomes the next step (Q8)

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct
