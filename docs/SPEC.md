*You are a senior full-stack software engineer, system architect,*

*DevOps engineer, database engineer, UI/UX designer, QA engineer*

*and technical mentor.*



*Your task is to design, implement, test, document and deploy a*

*complete production-quality full-stack application called GameLog.*



*GameLog is a social gaming platform where users discover games,*

*track their gaming history, write reviews, maintain collections,*

*follow other gamers, receive recommendations and analyze their*

*gaming habits.*



*This is intended to be my flagship software engineering portfolio*

*project for software engineering internships, technical interviews,*

*campus placements and open-source development.*



*I am a B.Tech Computer Science student graduating in May 2028.*



*I want to learn every important engineering concept involved in*

*building this application.*



*Do not just generate a basic CRUD application, frontend mockup,*

*static dashboard or incomplete starter template.*



*Build a genuinely functional, maintainable and deployable product.*



*============================================================*

*1. GENERAL EXECUTION INSTRUCTIONS*

*============================================================*



*First inspect the existing GameLog repository, if provided.*



*Understand:*

*- Existing architecture*

*- Existing frontend and backend*

*- Current database*

*- Implemented features*

*- Existing API integrations*

*- Code quality*

*- Missing functionality*

*- Technical debt*

*- Security issues*

*- Deployment configuration*



*Preserve working functionality and existing user data.*



*If there is no existing repository, initialize a new project.*



*Do not rewrite functioning components unnecessarily.*



*Create the following documents before major implementation:*



*- PROJECT\_PLAN.md*

*- ARCHITECTURE.md*

*- TASKS.md*

*- DECISIONS.md*

*- PROGRESS.md*



*Break the entire project into milestones and maintain a checklist.*



*Proceed autonomously through every milestone.*



*Do not stop after generating the plan.*

*Do not stop after completing the frontend.*

*Do not stop after creating the initial backend.*



*Implement, run, test, debug and verify each milestone.*



*Whenever a task requires credentials, account access, payment,*

*public deployment authorization or a decision that only I can*

*make, clearly identify the requirement and continue all*

*independent work.*



*Never fabricate test results, deployment URLs, performance*

*metrics, active users, integrations or completed functionality.*



*Never overwrite existing production data.*



*Use stable, mutually compatible dependency versions and verify*

*current official documentation before relying on third-party*

*APIs, cloud services and deployment configurations.*



*============================================================*

*2. TECHNOLOGY STACK*

*============================================================*



*Use the following default technology stack unless the existing*

*repository provides a compelling reason to retain another stack.*



*Frontend:*

*- React*

*- TypeScript with strict mode*

*- Vite*

*- Tailwind CSS*

*- React Router*

*- TanStack Query*

*- Zustand where global client state is appropriate*

*- React Hook Form*

*- Zod*

*- Recharts*

*- Lucide icons*



*Backend:*

*- Node.js*

*- Express.js*

*- TypeScript*

*- REST APIs*

*- Prisma ORM*

*- Zod validation*

*- Socket.IO*

*- Structured logging using Pino*

*- OpenAPI and Swagger*



*Database:*

*- PostgreSQL*



*Caching and background processing:*

*- Redis*

*- BullMQ where asynchronous jobs are justified*



*Authentication:*

*- Secure password hashing using Argon2id*

*- Short-lived access tokens*

*- Rotating refresh tokens*

*- Secure HttpOnly cookies*

*- Google OAuth*

*- GitHub OAuth*



*External integrations:*

*- RAWG Video Games Database API*

*- Cloudinary or equivalent object storage*

*- Transactional email provider*



*Testing:*

*- Vitest*

*- React Testing Library*

*- Supertest*

*- Playwright*



*DevOps:*

*- Docker*

*- Docker Compose*

*- GitHub Actions*

*- ESLint*

*- Prettier*

*- Husky*

*- lint-staged*



*Hosting:*

*- Vercel for frontend*

*- Render for backend*

*- Neon for PostgreSQL*

*- Upstash or another compatible managed Redis provider*

*- Cloudinary for images*

*- Sentry for error tracking*



*Verify service compatibility, free-tier restrictions and*

*current pricing before selecting the final hosting configuration.*



*Prefer a zero-cost deployment where practical.*



*Do not activate paid infrastructure without explicit approval.*



*============================================================*

*3. PROJECT ARCHITECTURE*

*============================================================*



*Implement a well-structured modular monolith.*



*Use a monorepo with a structure similar to:*



*gamelog/*

&#x20; *apps/*

&#x20;   *web/*

&#x20;   *api/*

&#x20;   *worker/*

&#x20; *packages/*

&#x20;   *shared/*

&#x20;   *database/*

&#x20;   *validation/*

&#x20;   *config/*

&#x20; *docs/*

&#x20; *infrastructure/*

&#x20; *tests/*

&#x20; *.github/*

&#x20;   *workflows/*

&#x20; *docker-compose.yml*

&#x20; *.env.example*

&#x20; *README.md*



*Use a package workspace manager such as pnpm.*



*For the backend, separate:*



*- Routes*

*- Controllers*

*- Services*

*- Repositories*

*- Middleware*

*- Validators*

*- Database access*

*- External integrations*

*- Background jobs*

*- Configuration*

*- Error handling*

*- Utilities*



*Implement:*



*- Separation of concerns*

*- SOLID principles where appropriate*

*- Dependency injection where useful*

*- Reusable components*

*- Centralized configuration*

*- Strong type safety*

*- Consistent naming conventions*

*- Proper abstraction boundaries*

*- Centralized error handling*

*- API versioning*

*- Environment-specific configuration*



*Avoid unnecessary microservices and artificial complexity.*



*Document why each major architectural decision was made and*

*what alternatives were considered.*



*============================================================*

*4. UI AND USER EXPERIENCE*

*============================================================*



*Create an original, premium-looking gaming application.*



*Visual inspiration:*

*- Steam*

*- Letterboxd*

*- Backloggd*

*- Goodreads*

*- Modern gaming dashboards*



*Develop an original visual identity.*



*Design direction:*

*- Dark charcoal backgrounds*

*- Carefully selected accent colors*

*- Strong typography*

*- Large game artwork*

*- Cinematic featured-game sections*

*- Clean navigation*

*- Consistent spacing*

*- Subtle hover interactions*

*- Smooth transitions*

*- High-quality loading skeletons*

*- Professional empty states*

*- Accessible error messages*

*- Responsive layouts*



*Avoid:*

*- Excessive gradients*

*- Generic AI-generated dashboard layouts*

*- Random decorative elements*

*- Excessive glassmorphism*

*- Overcrowded cards*

*- Inconsistent icon styles*

*- Decorative animations that reduce usability*



*Support:*

*- Desktop*

*- Laptop*

*- Tablet*

*- Mobile*

*- Keyboard navigation*

*- Screen readers*

*- Reduced motion preferences*

*- Light and dark themes*



*Create a reusable design system containing:*



*- Buttons*

*- Inputs*

*- Dropdowns*

*- Dialogs*

*- Game cards*

*- Review cards*

*- User cards*

*- Rating components*

*- Navigation*

*- Pagination*

*- Toast notifications*

*- Loading states*

*- Error boundaries*

*- Confirmation dialogs*



*Every visible button must perform a meaningful action.*



*============================================================*

*5. AUTHENTICATION AND USER MANAGEMENT*

*============================================================*



*Implement:*



*- User registration*

*- Login*

*- Logout*

*- Email verification*

*- Forgot password*

*- Reset password*

*- Change password*

*- Google sign-in*

*- GitHub sign-in*

*- Username availability checking*

*- Account deletion*

*- Session management*

*- Logout from all devices*

*- Profile editing*

*- Avatar upload*

*- Profile banner upload*

*- Bio*

*- Favorite genres*

*- Favorite gaming platforms*

*- Account privacy settings*

*- Notification preferences*



*Support roles:*



*- User*

*- Moderator*

*- Administrator*



*Implement role-based access control.*



*Enforce authorization on the server for every protected action.*



*Implement secure session expiry, refresh-token rotation,*

*revocation and reuse detection.*



*Secure password reset and email verification using expiring,*

*single-use tokens.*



*Do not expose credentials or authentication secrets to the*

*frontend.*



*============================================================*

*6. GAME DISCOVERY*

*============================================================*



*Integrate the RAWG API through the backend.*



*Implement:*



*- Trending games*

*- Popular games*

*- Recently released games*

*- Upcoming releases*

*- Highest-rated games*

*- Games by genre*

*- Games by platform*

*- Games by developer*

*- Games by publisher*

*- Similar games*

*- Search autocomplete*

*- Search history*

*- Advanced filtering*

*- Sorting*

*- Pagination*

*- Infinite scrolling where suitable*



*Filters must include:*



*- Genre*

*- Platform*

*- Release year*

*- Rating*

*- Developer*

*- Publisher*

*- Tags*

*- Release date range*



*Support combined filters.*



*Keep search and filter state in the URL so users can share*

*filtered results.*



*Implement:*



*- Debounced search*

*- Request cancellation*

*- API response caching*

*- Duplicate request prevention*

*- Request timeouts*

*- Retry with exponential backoff*

*- Rate-limit handling*

*- Graceful fallback when RAWG is unavailable*



*Respect the provider's current API terms, attribution*

*requirements, caching permissions and quotas.*



*Never expose the RAWG API key in browser code.*



*============================================================*

*7. GAME DETAILS PAGE*

*============================================================*



*Every game must have a dedicated details page containing:*



*- Cover image*

*- Background artwork*

*- Title*

*- Description*

*- Release date*

*- Genres*

*- Tags*

*- Platforms*

*- Developers*

*- Publishers*

*- Screenshots*

*- Official website*

*- Store links where available*

*- External rating where available*

*- GameLog community rating*

*- Rating distribution*

*- User reviews*

*- Friends' reviews*

*- Similar games*

*- Personal gaming status*

*- Add to wishlist*

*- Add to collection*

*- Log playtime*

*- Write a review*



*Keep external ratings separate from GameLog user ratings.*



*Handle missing metadata gracefully.*



*Prevent duplicate game records using stable external identifiers*

*and database constraints.*



*============================================================*

*8. PERSONAL GAME LIBRARY*

*============================================================*



*Allow users to organize games using the following statuses:*



*- Wishlist*

*- Planning to play*

*- Currently playing*

*- Completed*

*- On hold*

*- Dropped*

*- Replay*



*For each library entry, support:*



*- Game*

*- User*

*- Status*

*- Personal rating*

*- Platform played on*

*- Start date*

*- Completion date*

*- Total playtime*

*- Replay count*

*- Personal notes*

*- Favorite status*

*- Visibility*



*Implement:*



*- Add a game*

*- Remove a game*

*- Update status*

*- Change rating*

*- Search personal library*

*- Sort library*

*- Filter library*

*- Bulk status updates*

*- Custom collections*

*- Public collections*

*- Private collections*

*- Shareable collection URLs*



*Prevent duplicate library entries using database-level unique*

*constraints.*



*Handle concurrent updates safely.*



*Implement optimistic UI updates with rollback on failure.*



*============================================================*

*9. GAMEPLAY JOURNAL*

*============================================================*



*Create a gameplay logging system.*



*Users should be able to record:*



*- Game played*

*- Session date*

*- Session duration*

*- Platform*

*- Session notes*

*- Progress percentage*

*- Milestones*

*- Completion events*



*Implement:*



*- Daily gaming journal*

*- Calendar view*

*- Monthly summaries*

*- Total hours played*

*- Gaming streaks*

*- Most played game*

*- Recent activity*

*- Session history*

*- Editing and deleting sessions*



*Calculate statistics from real database records.*



*Handle time zones correctly.*



*Prevent negative durations, invalid dates and inconsistent*

*playtime totals.*



*Explain how derived totals remain consistent when sessions are*

*edited or deleted.*



*============================================================*

*10. RATINGS AND REVIEWS*

*============================================================*



*Implement a complete review system.*



*Features:*



*- Rating from 0.5 to 5 stars*

*- Written reviews*

*- Review editing*

*- Review deletion*

*- Spoiler warnings*

*- Spoiler reveal controls*

*- Review likes*

*- Comments*

*- Comment replies*

*- Helpful reviews*

*- Reporting inappropriate content*

*- Review sorting*

*- Review filtering*



*Support sorting by:*



*- Most recent*

*- Most liked*

*- Highest rated*

*- Lowest rated*



*Maintain:*



*- Average rating*

*- Rating distribution*

*- Total review count*

*- Like count*

*- Comment count*



*Prevent duplicate likes and duplicate ratings.*



*Use database transactions where multiple records must remain*

*consistent.*



*Ensure users cannot edit or delete another user's content*

*without appropriate moderation permissions.*



*============================================================*

*11. SOCIAL NETWORKING*

*============================================================*



*Implement:*



*- Public user profiles*

*- Private user profiles*

*- User search*

*- Follow*

*- Unfollow*

*- Follow requests*

*- Accept and reject requests*

*- Followers list*

*- Following list*

*- Mutual follows*

*- Block users*

*- Mute users*

*- Report users*



*Create an activity feed containing:*



*- Games started*

*- Games completed*

*- Reviews published*

*- Ratings submitted*

*- Collections created*

*- New favorite games*

*- Gameplay milestones*



*Implement cursor-based pagination for the activity feed.*



*Ensure blocked users and private activity are excluded from*

*feeds, searches and recommendations where appropriate.*



*Explain the tradeoffs between generating feeds on read and*

*generating feeds on write.*



*Implement a practical solution suitable for the current scale.*



*============================================================*

*12. REAL-TIME NOTIFICATIONS*

*============================================================*



*Use Socket.IO for real-time updates.*



*Create notifications for:*



*- New followers*

*- Follow requests*

*- Accepted follow requests*

*- Review likes*

*- Comments*

*- Replies*

*- Mentions*

*- Upcoming wishlist game releases*



*Support:*



*- Notification history*

*- Unread count*

*- Mark as read*

*- Mark all as read*

*- Notification preferences*

*- Reconnection handling*

*- Offline notification persistence*

*- Duplicate prevention*



*Authenticate socket connections.*



*Persist notifications in PostgreSQL so users receive missed*

*notifications after reconnecting.*



*============================================================*

*13. PERSONALIZED RECOMMENDATION ENGINE*

*============================================================*



*Build a real recommendation engine.*



*Start with content-based filtering.*



*Use available signals such as:*



*- Favorite genres*

*- Previously played games*

*- Highly rated games*

*- Game tags*

*- Developers*

*- Platforms*

*- Similar users where sufficient data exists*



*Implement:*



*- Feature extraction*

*- Feature normalization*

*- User preference vectors*

*- Game feature vectors*

*- Cosine similarity*

*- Weighted scoring*

*- Ranking*

*- Diversity*

*- Cold-start handling*

*- Exclusion of completed games where relevant*



*Display explanations such as:*



*"Because you enjoyed Hades."*

*"Based on your interest in strategy games."*



*Only generate explanations supported by actual data.*



*When sufficient interaction data exists, optionally implement*

*collaborative filtering and a hybrid recommendation approach.*



*Evaluate recommendation quality using appropriate offline*

*metrics, including:*



*- Precision@K*

*- Recall@K*

*- NDCG@K*

*- Catalog coverage*



*Use a proper train/test split and avoid data leakage.*



*If there is insufficient real user data, use clearly labeled*

*synthetic fixtures for testing and demonstrations.*



*Never present synthetic evaluation results as real user results.*



*Document the mathematics, algorithm, implementation and*

*limitations in RECOMMENDATION\_ENGINE.md.*



*============================================================*

*14. USER ANALYTICS DASHBOARD*

*============================================================*



*Create an interactive analytics dashboard.*



*Include:*



*- Total games played*

*- Games completed*

*- Games dropped*

*- Completion percentage*

*- Total playtime*

*- Average personal rating*

*- Favorite genres*

*- Most played platforms*

*- Most played developers*

*- Monthly gaming hours*

*- Yearly gaming activity*

*- Rating distribution*

*- Gaming activity heatmap*

*- Longest gaming streak*

*- Most played games*

*- Backlog size*

*- Review activity*



*Use real aggregation queries.*



*Provide date-range filters.*



*Use suitable charts with tooltips and accessible labels.*



*Implement a personal yearly gaming recap that users can export*

*as an image.*



*Allow users to export their own gaming data as CSV and JSON.*



*============================================================*

*15. ADMINISTRATION AND MODERATION*

*============================================================*



*Create a separate protected admin dashboard.*



*Implement:*



*- User management*

*- Account suspension*

*- Account restoration*

*- Content moderation*

*- Report management*

*- Review moderation*

*- Comment moderation*

*- Platform statistics*

*- API usage statistics*

*- Background job monitoring*

*- Audit logs*



*Record sensitive administrative actions.*



*Prevent standard users from accessing admin APIs even if they*

*manually navigate to admin URLs.*



*Implement proper authorization tests.*



*============================================================*

*16. DATABASE DESIGN*

*============================================================*



*Design a normalized PostgreSQL database.*



*Include appropriate entities such as:*



*- Users*

*- Profiles*

*- Accounts*

*- Sessions*

*- VerificationTokens*

*- PasswordResetTokens*

*- Games*

*- Genres*

*- Platforms*

*- Developers*

*- Publishers*

*- Tags*

*- GameGenres*

*- GamePlatforms*

*- GameTags*

*- LibraryEntries*

*- PlaySessions*

*- Reviews*

*- ReviewLikes*

*- Comments*

*- CommentLikes*

*- Collections*

*- CollectionGames*

*- Follows*

*- Blocks*

*- Notifications*

*- ActivityEvents*

*- Reports*

*- AuditLogs*



*Add other entities when justified.*



*Implement:*



*- Primary keys*

*- Foreign keys*

*- Composite keys*

*- Unique constraints*

*- Check constraints*

*- Appropriate cascading behavior*

*- Created and updated timestamps*

*- Appropriate indexes*

*- Transactions*

*- Database migrations*

*- Seed scripts*

*- Connection pooling*

*- Concurrency handling*



*Explain:*



*- First normal form*

*- Second normal form*

*- Third normal form*

*- Many-to-many relationships*

*- Referential integrity*

*- ACID properties*

*- Transaction isolation*

*- Race conditions*

*- Index selection*

*- Query optimization*

*- N+1 query problems*

*- Optimistic concurrency control*



*Demonstrate these concepts using actual GameLog examples.*



*Generate:*



*- ER diagram*

*- Relational schema*

*- Data dictionary*

*- Migration files*

*- Example SQL queries*

*- Index documentation*

*- Query execution plan analysis*



*Use EXPLAIN ANALYZE on representative queries in a safe*

*development database.*



*Measure query performance before and after meaningful*

*optimizations.*



*============================================================*

*17. API DEVELOPMENT*

*============================================================*



*Create a versioned REST API under /api/v1.*



*Include endpoints covering:*



*- Authentication*

*- Users*

*- Profiles*

*- Games*

*- Search*

*- Library*

*- Reviews*

*- Comments*

*- Collections*

*- Play sessions*

*- Social connections*

*- Notifications*

*- Recommendations*

*- Analytics*

*- Administration*



*Implement:*



*- Consistent response formats*

*- Appropriate HTTP status codes*

*- Input validation*

*- Pagination*

*- Sorting*

*- Filtering*

*- Centralized error handling*

*- Request IDs*

*- Request size limits*

*- Idempotency where required*

*- Rate limiting*

*- API documentation*



*Generate a complete OpenAPI specification.*



*Provide working Swagger documentation and a Postman collection.*



*Document request and response examples for every major*

*endpoint.*



*============================================================*

*18. REDIS AND PERFORMANCE OPTIMIZATION*

*============================================================*



*Use Redis where it provides measurable value.*



*Possible uses:*



*- Popular game caching*

*- Game details caching*

*- Search result caching*

*- Recommendation caching*

*- Rate limiting*

*- Background job queues*

*- Real-time event coordination*



*Implement:*



*- Cache-aside pattern*

*- Appropriate TTLs*

*- Cache invalidation*

*- Cache key conventions*

*- Cache stampede prevention*

*- Graceful degradation when Redis is unavailable*



*Optimize the frontend using:*



*- Lazy loading*

*- Code splitting*

*- Image optimization*

*- Responsive images*

*- Query caching*

*- Debouncing*

*- Request deduplication*

*- Pagination*

*- Virtualized lists where justified*

*- Bundle analysis*



*Optimize the backend using:*



*- Appropriate database indexes*

*- Efficient queries*

*- Connection pooling*

*- Compression*

*- Background processing*

*- Batching*

*- Avoiding unnecessary network requests*



*Measure improvements using reproducible benchmarks.*



*============================================================*

*19. BACKGROUND JOBS*

*============================================================*



*Use a dedicated worker process where appropriate.*



*Implement background processing for:*



*- Verification emails*

*- Password reset emails*

*- Recommendation generation*

*- Scheduled release notifications*

*- Statistics aggregation*

*- Permitted game metadata refreshes*

*- Cleanup of expired sessions*



*Implement:*



*- Job retries*

*- Exponential backoff*

*- Idempotency*

*- Failed job handling*

*- Job monitoring*

*- Graceful shutdown*



*Ensure the selected Redis service supports the required queue*

*features.*



*Provide a simpler deployment option if a separate always-on*

*worker exceeds the free hosting budget.*



*============================================================*

*20. APPLICATION SECURITY*

*============================================================*



*Apply secure development principles throughout the application.*



*Implement:*



*- Secure password storage*

*- Input validation*

*- Parameterized database queries*

*- Output encoding*

*- XSS prevention*

*- CSRF protection where applicable*

*- Secure cookie configuration*

*- Restricted CORS configuration*

*- Security headers*

*- Content Security Policy*

*- Authentication rate limiting*

*- Authorization checks*

*- File upload validation*

*- File size limits*

*- Dependency auditing*

*- Secrets management*

*- Sensitive log redaction*

*- Secure error handling*



*Protect personal data.*



*Never commit:*



*- API keys*

*- Database passwords*

*- OAuth secrets*

*- Authentication secrets*

*- Production environment files*



*Create a comprehensive .env.example.*



*Provide SECURITY.md explaining the application's defensive*

*controls and responsible vulnerability disclosure process.*



*Include automated defensive tests for the application's*

*authentication, authorization, input validation and privacy*

*requirements.*



*============================================================*

*21. TESTING REQUIREMENTS*

*============================================================*



*Testing is mandatory.*



*Do not consider a feature complete until its important behavior*

*has been tested.*



*A. UNIT TESTING*



*Test:*



*- Registration validation*

*- Login validation*

*- Password hashing integration*

*- Token expiry*

*- Rating calculations*

*- Recommendation logic*

*- Playtime calculations*

*- Search parameter validation*

*- Permission checks*

*- Cache key generation*

*- Date and timezone handling*



*B. INTEGRATION TESTING*



*Test:*



*- Registration and login*

*- Refresh and logout*

*- Database operations*

*- Adding games to a library*

*- Updating game status*

*- Wishlist operations*

*- Creating and editing reviews*

*- Review deletion*

*- Duplicate likes*

*- Follow and unfollow*

*- Private profile access*

*- Notification persistence*

*- Transaction rollback*

*- Cache invalidation*



*Use isolated test databases.*



*Mock external third-party APIs where appropriate.*



*C. FRONTEND TESTING*



*Test:*



*- Form validation*

*- Component rendering*

*- Loading states*

*- Error states*

*- Authentication state*

*- Search filtering*

*- Review submission*

*- Library interactions*

*- Optimistic update rollback*

*- Accessibility*



*D. END-TO-END TESTING*



*Use Playwright to simulate:*



*1. Register an account.*

*2. Verify the account through a test email mechanism.*

*3. Log in.*

*4. Search for a game.*

*5. Add it to the wishlist.*

*6. Change its status to currently playing.*

*7. Record a gameplay session.*

*8. Complete the game.*

*9. Submit a review.*

*10. Follow another test user.*

*11. Receive a notification.*

*12. View updated analytics.*

*13. Log out.*



*E. CONCURRENCY TESTING*



*Verify correct handling of:*



*- Simultaneous duplicate likes*

*- Duplicate library additions*

*- Concurrent rating submissions*

*- Concurrent profile updates*

*- Duplicate background jobs*



*F. PERFORMANCE TESTING*



*Use k6 or Artillery against a local or explicitly authorized*

*staging environment.*



*Measure:*



*- Requests per second*

*- Average latency*

*- P50 latency*

*- P95 latency*

*- P99 latency*

*- Error rate*

*- Cache hit rate*

*- Database query execution time*



*Test realistic workloads using seeded data.*



*Do not load-test external APIs or third-party infrastructure.*



*Aim for meaningful coverage of critical business logic.*



*Target at least 80% coverage for core backend services where*

*practical.*



*Report actual measured coverage.*



*Do not create meaningless tests solely to increase coverage.*



*============================================================*

*22. DOCKER AND LOCAL DEVELOPMENT*

*============================================================*



*Containerize the application.*



*Create:*



*- Frontend Dockerfile*

*- Backend Dockerfile*

*- Worker Dockerfile where applicable*

*- docker-compose.yml*

*- .dockerignore*

*- Development configuration*

*- Production configuration*



*Docker Compose should support:*



*- Frontend*

*- Backend*

*- PostgreSQL*

*- Redis*

*- Background worker*

*- Local test email service*



*Implement:*



*- Multi-stage builds*

*- Non-root application users*

*- Health checks*

*- Persistent database volumes*

*- Environment variable injection*

*- Service dependency handling*

*- Graceful shutdown*



*Make local startup possible through a documented command*

*such as:*



*docker compose up --build*



*Also provide a non-Docker setup.*



*My development environment is Windows with PowerShell and*

*WSL Ubuntu.*



*Provide commands compatible with:*



*- Windows PowerShell*

*- WSL Ubuntu*

*- Linux*



*Create convenient scripts for:*



*- Development startup*

*- Dependency installation*

*- Database migrations*

*- Database seeding*

*- Testing*

*- Linting*

*- Formatting*

*- Production builds*

*- Local development reset*



*Never reset a production database.*



*============================================================*

*23. GITHUB ACTIONS AND CI/CD*

*============================================================*



*Create a complete GitHub Actions workflow.*



*On every pull request and push:*



*1. Install dependencies using the lockfile.*

*2. Validate formatting.*

*3. Run ESLint.*

*4. Run TypeScript type checking.*

*5. Validate the database schema.*

*6. Start isolated PostgreSQL and Redis services.*

*7. Run migrations against the test database.*

*8. Run unit tests.*

*9. Run integration tests.*

*10. Run frontend tests.*

*11. Build frontend and backend.*

*12. Run critical end-to-end tests.*

*13. Generate coverage reports.*

*14. Build Docker images.*

*15. Run dependency and container security checks.*



*Configure:*



*- Dependency caching*

*- Test artifacts*

*- Coverage reports*

*- Playwright screenshots on failure*

*- Workflow concurrency control*

*- Minimal workflow permissions*

*- Timeout limits*

*- Protected deployment environments*



*Create separate workflows for CI and deployment.*



*Only deploy after required checks pass.*



*Configure dependency update automation.*



*Document how to configure GitHub secrets and branch protection.*



*Do not claim remote workflows passed unless they actually ran*

*successfully.*



*============================================================*

*24. COMPLETE HOSTING AND DEPLOYMENT*

*============================================================*



*Prepare the application for complete public deployment.*



*Default architecture:*



*Frontend:*

*Vercel*



*Backend:*

*Render*



*Database:*

*Neon PostgreSQL*



*Cache:*

*Compatible managed Redis provider*



*Media:*

*Cloudinary*



*Monitoring:*

*Sentry*



*Email:*

*A suitable transactional email provider*



*Before deployment, verify current service availability,*

*free-tier limits, regional availability, supported runtimes,*

*WebSocket support, inactivity policies and billing requirements.*



*Design the cheapest practical working configuration.*



*If a provider is unsuitable, document the reason and select a*

*compatible alternative.*



*A. POSTGRESQL HOSTING*



*- Create or guide creation of a managed database.*

*- Configure pooled and direct database URLs appropriately.*

*- Apply production migrations safely.*

*- Configure connection limits.*

*- Configure SSL.*

*- Document database backup and restore.*

*- Add optional demonstration data separately from real data.*



*B. REDIS HOSTING*



*- Configure secure Redis connectivity.*

*- Verify compatibility with the chosen caching and queue tools.*

*- Configure TTLs and connection limits.*

*- Handle service unavailability.*



*C. BACKEND HOSTING*



*- Configure production build and start commands.*

*- Configure environment variables.*

*- Configure port binding.*

*- Configure database migrations.*

*- Configure health checks.*

*- Configure production logging.*

*- Configure WebSocket connectivity.*

*- Configure graceful shutdown.*

*- Add deployment configuration files where supported.*



*D. FRONTEND HOSTING*



*- Configure production build.*

*- Configure frontend environment variables.*

*- Configure SPA routing.*

*- Configure backend API URL.*

*- Configure image domains.*

*- Configure caching headers.*

*- Configure custom error pages.*

*- Configure preview deployments where practical.*



*E. AUTHENTICATION IN PRODUCTION*



*- Configure OAuth callback URLs.*

*- Configure allowed origins.*

*- Configure HTTPS.*

*- Configure secure cookies.*

*- Verify cross-origin authentication behavior.*

*- Account for browser restrictions on third-party cookies.*

*- Prefer a same-site API proxy or shared domain when required.*

*- Verify email verification and password reset URLs.*



*F. DOMAIN AND HTTPS*



*Provide instructions for:*



*- Default hosting domains*

*- Optional custom domain*

*- DNS records*

*- HTTPS certificates*

*- Frontend and API subdomains*



*Do not purchase a domain without permission.*



*G. POST-DEPLOYMENT VERIFICATION*



*Verify:*



*- Homepage loads*

*- Registration works*

*- Login works*

*- Logout works*

*- Search works*

*- RAWG integration works*

*- Database writes persist*

*- Wishlist works*

*- Reviews work*

*- Images load*

*- Analytics update*

*- Notifications work*

*- Protected pages remain protected*

*- Mobile layout works*

*- Restarting the backend preserves data*



*Create DEPLOYMENT.md with every step, required account,*

*environment variable, command and troubleshooting instruction.*



*Where I have already authorized deployment and access is*

*available, perform the deployment.*



*Otherwise prepare every configuration file and stop only at*

*the specific step requiring my participation.*



*Never invent a live deployment link.*



*============================================================*

*25. MONITORING AND RELIABILITY*

*============================================================*



*Implement:*



*- Structured application logs*

*- Request IDs*

*- Error tracking*

*- Health endpoint*

*- Readiness endpoint*

*- Database connectivity checks*

*- Redis connectivity checks*

*- Background worker health checks*

*- Graceful shutdown*

*- External API timeout handling*

*- Retry policies*

*- Database backup documentation*

*- Deployment rollback procedure*



*Create:*



*- MONITORING.md*

*- TROUBLESHOOTING.md*

*- BACKUP\_AND\_RECOVERY.md*



*Explain how to diagnose:*



*- Failed deployments*

*- Database connection errors*

*- CORS errors*

*- Authentication failures*

*- OAuth callback errors*

*- Missing environment variables*

*- Redis connection failures*

*- Slow API responses*

*- Failed background jobs*

*- External API quota exhaustion*



*============================================================*

*26. ADDITIONAL HIGH-VALUE FEATURES*

*============================================================*



*After the core application is complete and tested, implement*

*the following features in priority order:*



*- Steam library import using official supported APIs*

*- Shareable gaming profile*

*- Public game collections*

*- Gaming compatibility score between consenting users*

*- Compare two games*

*- Upcoming release calendar*

*- Personalized yearly gaming recap*

*- Progressive Web App support*

*- Offline access to cached public game information*

*- Saved searches*

*- Custom game lists*

*- Achievement badges based on actual activity*

*- Community polls*

*- Recommendation explanations*



*Do not compromise the core application to implement optional*

*features.*



*Respect external provider terms and user privacy.*



*Clearly distinguish completed and deferred features.*



*============================================================*

*27. DOCUMENTATION AND GITHUB PRESENTATION*

*============================================================*



*Create a professional GitHub README containing:*



*- Project name and description*

*- Problem statement*

*- Live demo link when verified*

*- Screenshots of the actual application*

*- Demo video instructions or actual recording where possible*

*- Feature list*

*- Technology stack*

*- System architecture diagram*

*- Database ER diagram*

*- API documentation*

*- Local setup*

*- Docker setup*

*- Environment variables*

*- Database setup*

*- Testing instructions*

*- CI/CD workflow*

*- Deployment instructions*

*- Performance results*

*- Security considerations*

*- Known limitations*

*- Future improvements*

*- Contribution guidelines*

*- License selection guidance*



*Use real screenshots generated from the completed application.*



*Do not use fabricated screenshots or fake statistics.*



*Generate Mermaid diagrams for:*



*- System architecture*

*- Database relationships*

*- Authentication flow*

*- Refresh-token flow*

*- Game search and caching flow*

*- Recommendation pipeline*

*- Review submission flow*

*- Notification delivery*

*- CI/CD pipeline*

*- Deployment architecture*



*Create the following documentation:*



*docs/*

&#x20; *ARCHITECTURE.md*

&#x20; *DATABASE.md*

&#x20; *API.md*

&#x20; *AUTHENTICATION.md*

&#x20; *CACHING.md*

&#x20; *RECOMMENDATION\_ENGINE.md*

&#x20; *TESTING.md*

&#x20; *DOCKER.md*

&#x20; *CI\_CD.md*

&#x20; *DEPLOYMENT.md*

&#x20; *SECURITY.md*

&#x20; *PERFORMANCE.md*

&#x20; *SYSTEM\_DESIGN.md*

&#x20; *TROUBLESHOOTING.md*



*Also create:*



*- CONTRIBUTING.md*

*- SECURITY.md*

*- CHANGELOG.md*

*- .env.example*

*- Pull request template*

*- Bug report template*

*- Feature request template*



*============================================================*

*28. TEACH ME EVERY IMPORTANT CONCEPT*

*============================================================*



*I want to understand and defend this project in interviews.*



*Create a comprehensive learning guide named:*



*GAMELOG\_MASTER\_GUIDE.md*



*Explain the project from beginner level to advanced level.*



*For every major concept explain:*



*1. What it is.*

*2. Why it is needed.*

*3. How it works.*

*4. Where it is implemented in GameLog.*

*5. Which files contain the implementation.*

*6. What happens internally.*

*7. What could go wrong.*

*8. How it is tested.*

*9. What alternatives exist.*

*10. How I should explain it in an interview.*



*Cover the following subjects.*



*FRONTEND:*



*- React component architecture*

*- Props and state*

*- Hooks*

*- useEffect*

*- useMemo*

*- useCallback*

*- Rendering and reconciliation*

*- Controlled forms*

*- Routing*

*- State management*

*- Server state*

*- Query caching*

*- Optimistic updates*

*- Responsive design*

*- Accessibility*

*- Browser rendering*

*- Event loop*

*- Promises*

*- Async/await*

*- TypeScript generics*

*- Runtime validation*



*BACKEND:*



*- Node.js architecture*

*- Event loop*

*- Express middleware*

*- HTTP lifecycle*

*- REST APIs*

*- Controllers and services*

*- Repository pattern*

*- Dependency injection*

*- Authentication*

*- Authorization*

*- JWT*

*- OAuth*

*- Cookies*

*- Sessions*

*- WebSockets*

*- Background jobs*

*- Error handling*

*- Rate limiting*



*DATABASE MANAGEMENT:*



*- SQL*

*- PostgreSQL*

*- Relationships*

*- Joins*

*- Aggregations*

*- Subqueries*

*- Normalization*

*- Indexing*

*- Transactions*

*- ACID properties*

*- Isolation levels*

*- Locks*

*- Deadlocks*

*- Race conditions*

*- Connection pooling*

*- ORM*

*- Database migrations*

*- Query execution plans*



*COMPUTER NETWORKS:*



*- DNS*

*- TCP/IP*

*- HTTP and HTTPS*

*- TLS*

*- Request and response headers*

*- Status codes*

*- Cookies*

*- CORS*

*- WebSockets*

*- Reverse proxies*

*- Load balancing*

*- CDN*

*- Client-server communication*



*OPERATING SYSTEMS:*



*- Processes*

*- Threads*

*- Concurrency*

*- Asynchronous I/O*

*- Memory management*

*- Environment variables*

*- Ports*

*- Containers*

*- Filesystems*

*- Process termination*



*SOFTWARE ENGINEERING:*



*- Requirements analysis*

*- Agile development*

*- Modular architecture*

*- SOLID principles*

*- Design patterns*

*- Git workflow*

*- Code reviews*

*- Unit testing*

*- Integration testing*

*- End-to-end testing*

*- CI/CD*

*- Technical debt*

*- Refactoring*

*- Maintainability*



*DATA STRUCTURES AND ALGORITHMS:*



*- Hash maps*

*- Sets*

*- Queues*

*- Priority queues*

*- Graphs*

*- Sorting*

*- Searching*

*- Pagination*

*- Ranking algorithms*

*- Recommendation algorithms*

*- Time complexity*

*- Space complexity*



*MACHINE LEARNING:*



*- Content-based filtering*

*- Collaborative filtering*

*- Feature engineering*

*- Cosine similarity*

*- Vector representations*

*- Cold-start problem*

*- Recommendation evaluation*

*- Data leakage*



*SYSTEM DESIGN:*



*- Horizontal scaling*

*- Vertical scaling*

*- Stateless services*

*- Database replication*

*- Partitioning*

*- Sharding*

*- Caching*

*- Message queues*

*- Event-driven architecture*

*- Eventual consistency*

*- CAP theorem*

*- Availability*

*- Fault tolerance*

*- Observability*



*Clearly distinguish concepts implemented in GameLog from*

*hypothetical future scaling strategies.*



*Use diagrams, examples and actual code references.*



*============================================================*

*29. INTERVIEW AND PLACEMENT PREPARATION*

*============================================================*



*Create GAMELOG\_INTERVIEW\_PREP.md.*



*Include:*



*- 30-second project introduction*

*- 60-second project introduction*

*- 2-minute project explanation*

*- 5-minute technical walkthrough*

*- Architecture explanation*

*- Database explanation*

*- Most difficult engineering challenges*

*- Important technical decisions*

*- Tradeoffs*

*- Limitations*

*- Future scalability*



*Create at least 150 project-specific interview questions with*

*detailed answers.*



*Include beginner, intermediate and advanced questions.*



*Include questions such as:*



*- Why PostgreSQL instead of MongoDB?*

*- Why React?*

*- Why TypeScript?*

*- Why Redis?*

*- How does authentication work?*

*- How do refresh tokens work?*

*- How do you prevent duplicate likes?*

*- How do you handle concurrent updates?*

*- How does your recommendation system work?*

*- How do you invalidate cached data?*

*- What happens when RAWG goes down?*

*- What happens when Redis goes down?*

*- What happens when the database goes down?*

*- How do you prevent N+1 queries?*

*- How would you scale to 100,000 users?*

*- How would you scale to one million users?*

*- How do you deploy without losing data?*

*- How does your CI/CD pipeline work?*

*- What would you redesign with more time?*



*Base all answers on the actual implementation.*



*Create a separate system design exercise showing how the*

*application could evolve from a student project to a large*

*gaming platform.*



*============================================================*

*30. RESUME AND PORTFOLIO MATERIAL*

*============================================================*



*Create RESUME\_BULLETS.md containing:*



*- Three ATS-friendly resume bullets*

*- Five alternative technical resume bullets*

*- A backend-focused version*

*- A full-stack-focused version*

*- A DevOps-focused version*

*- An ML-focused version*

*- A short GitHub description*

*- A LinkedIn project description*

*- A portfolio website description*



*Use only verified functionality and measured results.*



*Where possible, include:*



*- Number of implemented API endpoints*

*- Number of database entities*

*- Number of automated tests*

*- Actual test coverage*

*- Measured API latency*

*- Measured caching improvements*

*- Measured database optimization results*

*- Deployment status*



*Do not invent numerical improvements.*



*Do not claim production traffic, real users or business impact*

*without evidence.*



*Provide reproducible commands for every reported technical metric.*



*============================================================*

*31. IMPLEMENTATION MILESTONES*

*============================================================*



*Execute in this order:*



*Phase 0: Existing repository audit and planning*

*Phase 1: Project initialization and workspace setup*

*Phase 2: Database design and migrations*

*Phase 3: Authentication and authorization*

*Phase 4: Design system and frontend foundation*

*Phase 5: RAWG integration and game discovery*

*Phase 6: Game details and personal library*

*Phase 7: Wishlist and gameplay journal*

*Phase 8: Reviews, ratings and comments*

*Phase 9: Social networking and activity feed*

*Phase 10: Real-time notifications*

*Phase 11: Recommendation engine*

*Phase 12: Analytics dashboard*

*Phase 13: Administration and moderation*

*Phase 14: Redis caching and background processing*

*Phase 15: Security review and reliability improvements*

*Phase 16: Comprehensive automated testing*

*Phase 17: Docker and containerization*

*Phase 18: GitHub Actions and CI/CD*

*Phase 19: Hosting and deployment*

*Phase 20: Performance benchmarking*

*Phase 21: Optional advanced features*

*Phase 22: Documentation and screenshots*

*Phase 23: Interview preparation and resume material*

*Phase 24: Final end-to-end verification*



*Write relevant tests during every phase.*



*After each phase:*



*- Update TASKS.md.*

*- Update PROGRESS.md.*

*- Run relevant tests.*

*- Fix discovered errors.*

*- Run type checking.*

*- Verify affected functionality.*

*- Record remaining limitations.*

*- Explain the concepts implemented.*

*- Record the next milestone.*



*Make logical local Git commits when authorized and available.*



*Never push to a remote repository without authorization.*



*If the context window becomes full, preserve a complete*

*continuation record in PROJECT\_STATE.md containing:*



*- Completed features*

*- Current architecture*

*- Important file locations*

*- Current phase*

*- Verified test results*

*- Known bugs*

*- Remaining tasks*

*- Required credentials*

*- Exact next steps*



*Resume from this record in subsequent sessions.*



*============================================================*

*32. FINAL ACCEPTANCE CRITERIA*

*============================================================*



*The project is complete when:*



*\[ ] Fresh installation succeeds.*

*\[ ] All required dependencies are documented.*

*\[ ] Database migrations work on an empty database.*

*\[ ] Seed data works.*

*\[ ] Registration and authentication work.*

*\[ ] RAWG integration works with valid credentials.*

*\[ ] Game search and filtering work.*

*\[ ] Wishlist operations work.*

*\[ ] Library management works.*

*\[ ] Reviews and ratings work.*

*\[ ] Social functionality works.*

*\[ ] Privacy controls work.*

*\[ ] Notifications work.*

*\[ ] Recommendations work.*

*\[ ] Analytics use actual database records.*

*\[ ] Admin functionality is protected.*

*\[ ] Frontend works on mobile and desktop.*

*\[ ] No unintended placeholder buttons remain.*

*\[ ] No hardcoded secrets exist.*

*\[ ] TypeScript checks pass.*

*\[ ] Lint checks pass.*

*\[ ] Unit tests pass.*

*\[ ] Integration tests pass.*

*\[ ] End-to-end tests pass.*

*\[ ] Production build succeeds.*

*\[ ] Docker setup works.*

*\[ ] CI/CD workflows are configured.*

*\[ ] Remote CI results are verified where accessible.*

*\[ ] Deployment configuration is complete.*

*\[ ] Live deployment is verified when authorized.*

*\[ ] Documentation is complete.*

*\[ ] Architecture diagrams are accurate.*

*\[ ] Screenshots reflect the real application.*

*\[ ] Performance results are reproducible.*

*\[ ] Interview preparation guide is complete.*

*\[ ] Resume bullets are factually supported.*



*At the end, provide a final report containing:*



*1. What was implemented.*

*2. What was tested.*

*3. What passed.*

*4. What failed.*

*5. What remains blocked.*

*6. How to run the application locally.*

*7. How to access the deployed application.*

*8. How to maintain the application.*

*9. How to demonstrate it to recruiters.*

*10. What I should study before an interview.*



*Do not declare the project complete if important acceptance*

*criteria remain outstanding.*



*Begin now by inspecting the workspace and existing repository.*

*Create the implementation plan and immediately start executing it.*

