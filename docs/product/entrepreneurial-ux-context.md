---
title: Entrepreneurial UX Context
status: Proposed (not yet approved against the SRS)
owner: Sebona Waktole (product owner)
phase: M0.4 input; applies to every P1 slice after approval
created: 2026-10-26
related: docs/product/design-references.md, docs/IMPLEMENTATION_PLAN.md
---

# Entrepreneurial UX Context

> **How to use this document**
>
> This is the product owner's vision for the entrepreneurial spirit of AyoungVest. It is a **design and product input**, not an instruction to build.
>
> 1. **The SRS stays the source of truth.** In M0.4, compare this document against the SRS. Anything not already in the SRS (for example, a research workspace, jobs, milestones or a dashboard) becomes a **proposed SRS change** for the product owner to approve or reject. Nothing new is built without that approval.
> 2. **Normal slice workflow.** One branch per slice, at most 500 lines, screenshots, approval before merging.
> 3. **Public text needs approval** (D-192). Every headline, tagline, manifesto line, button label and empty-state message here is a *proposal* until approved and recorded in the decision log.
> 4. **No false claims.** Nothing says "verified", "AI-powered", or shows user numbers, partners, funding or progress unless it is real.
> 5. **Investment stays informational.** "Invest in Ideas", "Support This Venture" and any funding wording stay discovery-only, with no transactions, until legal review.
> 6. **No dead buttons.** A control only appears when its action works; otherwise it is hidden in the nav config.
> 7. **Low-bandwidth first.** Illustrations are light SVG or CSS, motion respects reduced-motion settings, and the bundle budget still applies.

---


## 1. Mission

You are working on **AyoungVest**, an ambitious AI-powered professional opportunity and innovation platform designed to help young people discover their potential, turn ideas into real-world solutions, build ventures, conduct research, attract collaborators, access resources, and create meaningful impact.

Your task is to integrate a powerful entrepreneurial philosophy into every relevant part of the existing product's UI/UX and frontend.

**AyoungVest must not feel like an ordinary job portal, a LinkedIn clone, or a passive directory of opportunities. It must feel like a living ecosystem for the next generation of creators, builders, researchers, founders, investors, and change-makers.**

The platform should encourage young people to stop thinking only about finding opportunities created by others and start recognizing that they can create opportunities themselves.

The central philosophy is:

> **Don't just wait for an opportunity. Create one.**
>
> Your idea could become a business. Your research could solve a national problem. Your invention could change an industry. Your skills could build something that does not exist yet.

This philosophy must be reflected in the actual product experience, not just written on the landing page.

## 2. Core Brand Philosophy

Use these ideas as the foundation of the design and product language.

**Brand:** AyoungVest

**Primary tagline:** Where young ideas meet opportunity.

**Supporting message:** Discover. Build. Connect. Grow.

**Entrepreneurial manifesto:**

- Every young person has the potential to create something meaningful.
- Problems are starting points for innovation.
- Ideas deserve a path toward experimentation, validation, and implementation.
- Young people should be empowered to build businesses, conduct research, invent technology, solve local problems, and create jobs.
- Collaboration, mentorship, knowledge, capital, and community can help turn ideas into impact.
- AyoungVest should make entrepreneurship feel accessible, practical, collaborative, and achievable.
- Success is not limited to obtaining employment. It can also mean founding a company, developing an invention, publishing research, launching a social enterprise, creating employment, or solving a community problem.

Do not communicate that employment is bad or that every young person must become an entrepreneur. AyoungVest should respect employment as a valuable path while making entrepreneurship, research, innovation, and independent creation equally visible and exciting.

## 3. Make the Homepage Inspire Action

Redesign or improve the existing homepage to tell a compelling story.

### Hero section

Create a visually striking, modern hero section that immediately communicates the idea of creating the future rather than waiting for it.

Suggested headline:

**The Future Isn't Just Something You Find. It's Something You Build.**

Suggested supporting text:

"Turn your ideas into projects, your projects into ventures, and your ambitions into impact. Discover opportunities, find collaborators, access knowledge, and build solutions that matter—with AyoungVest."

Primary CTA: **Start Building**

Secondary CTA: **Explore Opportunities**

Additional CTA or text link: **Discover What You Can Create**

The hero should include a meaningful visual narrative around young innovators transforming ideas into real projects. Use polished graphics such as connected idea nodes, research sketches, prototypes, collaborative workspaces, product concepts, data visualizations, and emerging venture ecosystems.

Avoid generic corporate stock imagery, excessive gradients, random floating circles, and meaningless decorative graphics.

If the repository already has an illustration or graphics library, use it where appropriate. Otherwise, create original graphics with the available frontend technologies, CSS, SVG, or a suitable existing icon library.

### A "You Can Build This" section

Create a section showing multiple ways a young person can create impact.

Use visually distinct cards for:

1. **Build a Startup** — Transform a problem into a business, test your idea, recruit a team, and find mentors.
2. **Invent Something** — Develop prototypes, explore new technology, and share inventions.
3. **Research a Solution** — Investigate real problems and turn research into practical applications.
4. **Solve a Community Problem** — Build solutions for education, agriculture, health, climate, transport, finance, and other community needs.
5. **Create With Others** — Find cofounders, researchers, developers, designers, and collaborators.
6. **Invest in Ideas** — Discover promising ventures and explore responsible ways to support innovation, subject to applicable legal requirements.
7. **Develop Your Career** — Find jobs, internships, fellowships, scholarships, and other opportunities to build skills and experience.

Every card must lead to a meaningful page, workflow, or appropriately scoped feature. Do not create buttons that look functional but do nothing.

### A "From Problem to Impact" section

Show a clear visual journey:

**Notice a Problem → Develop an Idea → Research and Validate → Build a Prototype → Find Your Team → Test in the Real World → Launch and Grow → Create Impact**

Represent this as a beautiful, responsive process visualization with connected stages, appropriate icons, and concise explanations.

Users should understand that they do not need to have a complete business plan or finished invention before joining AyoungVest.

### A "Start Where You Are" section

Communicate that people can begin with only:

- A problem they want to solve.
- A research question.
- A rough idea.
- A skill they want to apply.
- A prototype they want to improve.
- A desire to collaborate on something meaningful.

Primary CTA: **Bring Your Idea to Life**

Secondary CTA: **Find People to Build With**

## 4. Make Entrepreneurship Visible Throughout the Interface

Apply this philosophy across the complete product, not only the marketing website.

### Main navigation

Review the existing navigation and organize it around the platform's real capabilities.

Possible navigation items:

- Discover
- Opportunities
- Startups & Ventures
- Research & Innovation
- Collaborate
- Mentorship
- Jobs
- My Workspace

Use labels that are concise, intuitive, and appropriate for the current feature set. Do not add broken or empty destinations merely to fill the menu.

### Main dashboard

The dashboard should help users move from intention to action.

Create an action-oriented welcome section such as:

**"What will you build today?"**

Show personalized action cards such as:

- Start a new project.
- Publish an idea.
- Find a cofounder.
- Join a research team.
- Explore startup challenges.
- Discover relevant grants and fellowships.
- Find a mentor.
- Share a prototype.
- Validate an idea with community feedback.
- Find opportunities relevant to my skills.
- Continue developing an existing venture.

Include a "Continue Building" area showing the user's active projects, milestones, collaborators, and next recommended actions where the necessary data exists.

Use genuine user data and realistic loading, empty, and error states. Do not fabricate achievements, traction, funding, users, or progress statistics.

### Project and venture creation

Treat project creation as a central product experience.

Create a friendly, structured flow that helps a user move from a rough idea to a shareable project.

Suggested fields:

- Project or idea name.
- Problem being addressed.
- Who experiences the problem?
- Proposed solution.
- Project category.
- Current stage: Idea, Research, Validation, Prototype, Early Launch, or Growth.
- Skills needed.
- Team and collaboration needs.
- Resources needed.
- Location or intended market, if relevant.
- Expected social, economic, scientific, or environmental impact.
- Public links, supporting research, and optional media.

Do not force users to complete every field before sharing an early-stage idea. Support drafts and progressive completion.

Use encouraging microcopy, such as:

"Your idea doesn't need to be perfect to get started."

"Start with the problem. Discover the solution as you build."

"Looking for a cofounder, researcher, designer, or developer? Make your needs visible."

Primary CTA: **Publish My Idea**

Secondary CTA: **Save Draft**

If these workflows already exist, improve them rather than rebuilding or duplicating them.

### Discover feed

Make the feed more than a stream of professional posts.

Support appropriate content types such as:

- Ideas looking for feedback.
- New ventures and prototypes.
- Research discoveries.
- Innovation challenges.
- Founder progress updates.
- Collaboration requests.
- Lessons learned from experiments.
- Newly available opportunities.
- Mentorship offers.
- Startup milestones and launches.

Provide contextual actions, including:

- Support this Project.
- Share Feedback.
- Join the Team.
- Offer Mentorship.
- Collaborate.
- Follow the Journey.
- Explore the Research.
- Find Out More.

Only display actions that correspond to implemented capabilities and valid permissions.

The visual hierarchy should favor meaningful work, learning, collaboration, and progress rather than vanity metrics alone.

### Opportunity Intelligence

Keep the platform's opportunity-discovery capabilities, but connect them to the user's own ambitions.

For example, when users explore a startup idea, help them discover relevant accelerators, grants, competitions, university labs, mentors, research programs, and training resources where available.

Explain why an opportunity is relevant and show eligibility criteria, deadlines, source links, and verification status when known.

Distinguish between verified information, information awaiting verification, and AI-generated recommendations. Never invent opportunities, funding availability, eligibility, or deadlines.

Suggested CTA: **Find Resources for My Idea**

### Research and innovation workspace

Create or improve an experience for people exploring scientific, technical, and social problems.

Include suitable workflows for:

- Publishing research interests.
- Sharing research or prototypes.
- Finding interdisciplinary collaborators.
- Creating a research project.
- Identifying skills and resources needed.
- Joining innovation challenges.
- Tracking experiments, milestones, and findings.

Do not portray research as exclusively academic. Encourage applied research, community experimentation, engineering, open innovation, and evidence-based problem-solving.

Suggested CTA: **Start Exploring a Problem**

### Venture marketplace

Present ventures as evolving journeys, not merely static listings.

Where supported by available data, show:

- Problem and proposed solution.
- Founder or team.
- Current development stage.
- Product or prototype.
- Progress milestones.
- Open collaboration roles.
- Mentorship needs.
- Public demonstrations or research.
- Market and impact goals.
- Funding or resource needs, clearly labeled.

Make early-stage ideas welcome while helping users understand that investment readiness and business validation take time.

Do not imply that listing a venture guarantees investment.

Investment-related functions must remain discovery or informational features unless the required legal, regulatory, compliance, and transaction infrastructure has been established.

## 5. Every Button Must Express a Meaningful Action

Review button text across the entire application.

Avoid using vague labels everywhere, such as "Submit," "Click Here," or "Learn More," when a clearer action is possible.

Use contextual language such as:

- Start Building
- Publish an Idea
- Create a Project
- Find a Cofounder
- Join a Research Team
- Explore Ventures
- Validate My Idea
- Find a Mentor
- Discover Opportunities
- Build My Team
- Share My Prototype
- Join an Innovation Challenge
- Find Resources for My Idea
- Continue My Project
- Explore a Solution
- Help Solve This Problem
- Support This Venture

These are examples, not a mandate to put every button everywhere.

Use a clear hierarchy of primary, secondary, and tertiary actions. Keep labels short, accessible, and consistent with the action's actual result.

For every button, link, tab, dropdown, filter, and form submission:

1. Identify the intended user outcome.
2. Connect it to a real implemented action or destination.
3. Provide loading, success, validation, and error states as appropriate.
4. Disable it only when the action genuinely cannot be performed.
5. Avoid fake success messages and decorative controls that imply functionality.
6. Ensure keyboard and mobile interaction works.
7. Keep destructive or irreversible actions clearly differentiated and confirmed.

Do not make every button visually dominant. The design should guide users toward important actions without overwhelming them.

## 6. Create an Original Visual Language for Builders

Develop a coherent visual system that expresses curiosity, experimentation, ambition, discovery, and forward movement.

### Visual metaphors

Use graphics inspired by:

- Seeds becoming trees.
- Sketches becoming prototypes.
- Connected minds and research networks.
- Blueprint lines and technical drawings.
- Circuit paths and connected ideas.
- Data flowing into discoveries.
- Small experiments developing into products.
- Teams connecting across disciplines.
- Local problems becoming scalable solutions.
- African innovation connected to the wider world.

Use these metaphors selectively. Avoid mixing so many visual styles that the interface feels inconsistent.

### Suggested visual direction

Preserve the established AyoungVest identity where appropriate:

- Forest green and emerald for growth, confidence, and possibility.
- Warm white and neutral backgrounds for readability.
- Deep charcoal for strong typography.
- Restrained gold or sunrise-orange accents for discovery, milestones, and important highlights.
- A modern, highly legible typeface.
- Generous whitespace and strong information hierarchy.
- Subtle motion that communicates progress and connection.
- Thoughtful cards, clear borders, consistent radii, and purposeful spacing.

Avoid overusing glassmorphism, neon effects, giant gradients, excessive rounded pills, random animations, and generic AI-generated startup aesthetics.

The result should feel like a premium, trustworthy innovation platform: ambitious but practical, youthful but professional, African in its confidence and relevance, and global in its standards.

### Icons and graphics

Choose icons that communicate the intended meaning.

Examples:

- Lightbulb or spark for ideas.
- Flask or microscope for research.
- Wrench, code, or blueprint for building.
- Network or users for collaboration.
- Rocket for launch.
- Compass for discovery.
- Sprout for growth.
- Chart or milestones for progress.
- Shield-check for verified opportunities.
- Globe for broader impact.

Use one consistent icon library and stroke style. Do not mix unrelated icon sets or use emojis as the main icon system.

Create original SVG or CSS illustrations where they add real value. Keep the graphics responsive, performant, accessible, and appropriate for the product's design system.

## 7. Use Empty States to Encourage Creation

Empty states are especially important because early users may have no connections, projects, messages, or achievements yet.

Replace dead ends with helpful next steps.

Examples:

**No projects yet**

"Every meaningful project begins with a question, a problem, or an idea. Start with yours."

CTA: **Create Your First Project**

**No collaborators yet**

"Your next breakthrough may come from someone who sees the problem differently."

CTA: **Find Your First Collaborator**

**No saved opportunities yet**

"Discover opportunities that match your ambitions and save the ones worth pursuing."

CTA: **Explore Opportunities**

**No research activity yet**

"You don't need every answer to begin asking better questions."

CTA: **Start a Research Project**

**No venture milestones yet**

"Progress begins with one clear next step."

CTA: **Set Your First Milestone**

Use these as inspiration and adapt them to the actual application state.

## 8. Make Progress Visible Without Manipulating Users

Introduce lightweight tools that help users take practical steps toward building something.

Where appropriate, include:

- Project milestones.
- Weekly building goals.
- Progress timelines.
- Collaboration status.
- Research stages.
- Idea validation checklists.
- Skill development goals.
- Saved resources.
- Completed experiments.
- Next-step recommendations.

Use progress indicators to support learning and persistence, not to pressure users into constant engagement.

Do not reward activity volume alone. Meaningful outcomes—learning, collaboration, validated assumptions, useful prototypes, completed research, and real-world impact—should matter more than vanity metrics.

Any gamification should be optional, transparent, and tied to constructive participation. Never invent progress data.

## 9. Make the Philosophy Inclusive and Practical

The experience should welcome young people with different resources, education levels, locations, abilities, and backgrounds.

Design for users who may:

- Have an idea but no team.
- Have skills but no project.
- Have a research question but limited equipment.
- Want to solve a local problem.
- Have a prototype but need feedback.
- Want to start a company but do not know where to begin.
- Want to support innovation through mentoring or investing.
- Prefer to build their career through employment.

Use plain, encouraging language. Do not make users feel unsuccessful because they have not founded a company.

Keep the design responsive, accessible, and localization-ready for English, Afaan Oromoo, and Amharic. Allow for longer translated text and different text rendering requirements.

Where connectivity is limited, avoid unnecessary heavy animation, oversized media, and expensive visual effects.


## 10. How This Becomes Work (M0.4 and P1)

### M0.4: first slice, analysis only (no code)

Deliver a gap analysis:

- **Matches the SRS:** what in this document the SRS already covers.
- **New:** proposed SRS changes, each with a short reason, for approval or rejection.
- **Legal:** anything touching investment or funding, marked "informational until legal review".

### M0.4: proposed slices, after the gap analysis is approved

| Slice | Content |
|---|---|
| Voice and tone | Writing guide: encouraging, plain, never belittling employment; English first, ready for Amharic and Afaan Oromoo |
| Action-label glossary | Approved button labels (e.g. "Start Building", "Publish My Idea", "Find a Cofounder"), with the action each one must perform |
| Empty-state copy | Approved empty-state messages and their actions (section 7) |
| Icon mapping | One icon library (lucide), one stroke style; meaning-to-icon table (section 6) |
| Illustration style | Original, light SVG motifs (seeds to trees, sketches to prototypes, connected ideas) |
| Landing page | Hero, "You Can Build This", "From Problem to Impact", "Start Where You Are", using only approved text and only live destinations |

### P1 and later

Each feature slice applies sections 4–9 to the features it builds: action-based buttons, encouraging empty states, drafts and progressive completion, honest progress. It does this only for features that exist and are in the approved SRS.

## 11. Quality Standard

A first-time visitor should feel:

- "I can start with the idea I have right now."
- "I can find people who can help me build it."
- "I can discover resources beyond my immediate environment."
- "I can learn, experiment, and make progress."
- "This platform values creators and problem-solvers."
- "I don't need to wait for someone else to define my future."

It should also feel credible to employers, universities, research organizations, mentors, accelerators and responsible investors. The platform must not become a motivational poster: inspiration always leads to a real, working action.

## 12. Reporting for Each Slice

Every slice that applies this document reports:

1. what changed and which files;
2. which workflows actually work, and which still need backend work;
3. which checks were actually run (never claim tests that weren't run);
4. which public text needs approval;
5. the recommended next step.

**The ultimate goal:** AyoungVest is a place where young people don't merely search for their future; they begin building it.
