_You are a senior full-stack software engineer, system architect,_

_DevOps engineer, database engineer, UI/UX designer, QA engineer_

_and technical mentor._

_Your task is to design, implement, test, document and deploy a_

_complete production-quality full-stack application called GameLog._

_GameLog is a social gaming platform where users discover games,_

_track their gaming history, write reviews, maintain collections,_

_follow other gamers, receive recommendations and analyze their_

_gaming habits._

_This is intended to be my flagship software engineering portfolio_

_project for software engineering internships, technical interviews,_

_campus placements and open-source development._

_I am a B.Tech Computer Science student graduating in May 2028._

_I want to learn every important engineering concept involved in_

_building this application._

_Do not just generate a basic CRUD application, frontend mockup,_

_static dashboard or incomplete starter template._

_Build a genuinely functional, maintainable and deployable product._

_============================================================_

_1. GENERAL EXECUTION INSTRUCTIONS_

_============================================================_

_First inspect the existing GameLog repository, if provided._

_Understand:_

_- Existing architecture_

_- Existing frontend and backend_

_- Current database_

_- Implemented features_

_- Existing API integrations_

_- Code quality_

_- Missing functionality_

_- Technical debt_

_- Security issues_

_- Deployment configuration_

_Preserve working functionality and existing user data._

_If there is no existing repository, initialize a new project._

_Do not rewrite functioning components unnecessarily._

_Create the following documents before major implementation:_

_- PROJECT_PLAN.md_

_- ARCHITECTURE.md_

_- TASKS.md_

_- DECISIONS.md_

_- PROGRESS.md_

_Break the entire project into milestones and maintain a checklist._

_Proceed autonomously through every milestone._

_Do not stop after generating the plan._

_Do not stop after completing the frontend._

_Do not stop after creating the initial backend._

_Implement, run, test, debug and verify each milestone._

_Whenever a task requires credentials, account access, payment,_

_public deployment authorization or a decision that only I can_

_make, clearly identify the requirement and continue all_

_independent work._

_Never fabricate test results, deployment URLs, performance_

_metrics, active users, integrations or completed functionality._

_Never overwrite existing production data._

_Use stable, mutually compatible dependency versions and verify_

_current official documentation before relying on third-party_

_APIs, cloud services and deployment configurations._

_============================================================_

_2. TECHNOLOGY STACK_

_============================================================_

_Use the following default technology stack unless the existing_

_repository provides a compelling reason to retain another stack._

_Frontend:_

_- React_

_- TypeScript with strict mode_

_- Vite_

_- Tailwind CSS_

_- React Router_

_- TanStack Query_

_- Zustand where global client state is appropriate_

_- React Hook Form_

_- Zod_

_- Recharts_

_- Lucide icons_

_Backend:_

_- Node.js_

_- Express.js_

_- TypeScript_

_- REST APIs_

_- Prisma ORM_

_- Zod validation_

_- Socket.IO_

_- Structured logging using Pino_

_- OpenAPI and Swagger_

_Database:_

_- PostgreSQL_

_Caching and background processing:_

_- Redis_

_- BullMQ where asynchronous jobs are justified_

_Authentication:_

_- Secure password hashing using Argon2id_

_- Short-lived access tokens_

_- Rotating refresh tokens_

_- Secure HttpOnly cookies_

_- Google OAuth_

_- GitHub OAuth_

_External integrations:_

_- RAWG Video Games Database API_

_- Cloudinary or equivalent object storage_

_- Transactional email provider_

_Testing:_

_- Vitest_

_- React Testing Library_

_- Supertest_

_- Playwright_

_DevOps:_

_- Docker_

_- Docker Compose_

_- GitHub Actions_

_- ESLint_

_- Prettier_

_- Husky_

_- lint-staged_

_Hosting:_

_- Vercel for frontend_

_- Render for backend_

_- Neon for PostgreSQL_

_- Upstash or another compatible managed Redis provider_

_- Cloudinary for images_

_- Sentry for error tracking_

_Verify service compatibility, free-tier restrictions and_

_current pricing before selecting the final hosting configuration._

_Prefer a zero-cost deployment where practical._

_Do not activate paid infrastructure without explicit approval._

_============================================================_

_3. PROJECT ARCHITECTURE_

_============================================================_

_Implement a well-structured modular monolith._

_Use a monorepo with a structure similar to:_

_gamelog/_

&#x20; _apps/_

&#x20; _web/_

&#x20; _api/_

&#x20; _worker/_

&#x20; _packages/_

&#x20; _shared/_

&#x20; _database/_

&#x20; _validation/_

&#x20; _config/_

&#x20; _docs/_

&#x20; _infrastructure/_

&#x20; _tests/_

&#x20; _.github/_

&#x20; _workflows/_

&#x20; _docker-compose.yml_

&#x20; _.env.example_

&#x20; _README.md_

_Use a package workspace manager such as pnpm._

_For the backend, separate:_

_- Routes_

_- Controllers_

_- Services_

_- Repositories_

_- Middleware_

_- Validators_

_- Database access_

_- External integrations_

_- Background jobs_

_- Configuration_

_- Error handling_

_- Utilities_

_Implement:_

_- Separation of concerns_

_- SOLID principles where appropriate_

_- Dependency injection where useful_

_- Reusable components_

_- Centralized configuration_

_- Strong type safety_

_- Consistent naming conventions_

_- Proper abstraction boundaries_

_- Centralized error handling_

_- API versioning_

_- Environment-specific configuration_

_Avoid unnecessary microservices and artificial complexity._

_Document why each major architectural decision was made and_

_what alternatives were considered._

_============================================================_

_4. UI AND USER EXPERIENCE_

_============================================================_

_Create an original, premium-looking gaming application._

_Visual inspiration:_

_- Steam_

_- Letterboxd_

_- Backloggd_

_- Goodreads_

_- Modern gaming dashboards_

_Develop an original visual identity._

_Design direction:_

_- Dark charcoal backgrounds_

_- Carefully selected accent colors_

_- Strong typography_

_- Large game artwork_

_- Cinematic featured-game sections_

_- Clean navigation_

_- Consistent spacing_

_- Subtle hover interactions_

_- Smooth transitions_

_- High-quality loading skeletons_

_- Professional empty states_

_- Accessible error messages_

_- Responsive layouts_

_Avoid:_

_- Excessive gradients_

_- Generic AI-generated dashboard layouts_

_- Random decorative elements_

_- Excessive glassmorphism_

_- Overcrowded cards_

_- Inconsistent icon styles_

_- Decorative animations that reduce usability_

_Support:_

_- Desktop_

_- Laptop_

_- Tablet_

_- Mobile_

_- Keyboard navigation_

_- Screen readers_

_- Reduced motion preferences_

_- Light and dark themes_

_Create a reusable design system containing:_

_- Buttons_

_- Inputs_

_- Dropdowns_

_- Dialogs_

_- Game cards_

_- Review cards_

_- User cards_

_- Rating components_

_- Navigation_

_- Pagination_

_- Toast notifications_

_- Loading states_

_- Error boundaries_

_- Confirmation dialogs_

_Every visible button must perform a meaningful action._

_============================================================_

_5. AUTHENTICATION AND USER MANAGEMENT_

_============================================================_

_Implement:_

_- User registration_

_- Login_

_- Logout_

_- Email verification_

_- Forgot password_

_- Reset password_

_- Change password_

_- Google sign-in_

_- GitHub sign-in_

_- Username availability checking_

_- Account deletion_

_- Session management_

_- Logout from all devices_

_- Profile editing_

_- Avatar upload_

_- Profile banner upload_

_- Bio_

_- Favorite genres_

_- Favorite gaming platforms_

_- Account privacy settings_

_- Notification preferences_

_Support roles:_

_- User_

_- Moderator_

_- Administrator_

_Implement role-based access control._

_Enforce authorization on the server for every protected action._

_Implement secure session expiry, refresh-token rotation,_

_revocation and reuse detection._

_Secure password reset and email verification using expiring,_

_single-use tokens._

_Do not expose credentials or authentication secrets to the_

_frontend._

_============================================================_

_6. GAME DISCOVERY_

_============================================================_

_Integrate the RAWG API through the backend._

_Implement:_

_- Trending games_

_- Popular games_

_- Recently released games_

_- Upcoming releases_

_- Highest-rated games_

_- Games by genre_

_- Games by platform_

_- Games by developer_

_- Games by publisher_

_- Similar games_

_- Search autocomplete_

_- Search history_

_- Advanced filtering_

_- Sorting_

_- Pagination_

_- Infinite scrolling where suitable_

_Filters must include:_

_- Genre_

_- Platform_

_- Release year_

_- Rating_

_- Developer_

_- Publisher_

_- Tags_

_- Release date range_

_Support combined filters._

_Keep search and filter state in the URL so users can share_

_filtered results._

_Implement:_

_- Debounced search_

_- Request cancellation_

_- API response caching_

_- Duplicate request prevention_

_- Request timeouts_

_- Retry with exponential backoff_

_- Rate-limit handling_

_- Graceful fallback when RAWG is unavailable_

_Respect the provider's current API terms, attribution_

_requirements, caching permissions and quotas._

_Never expose the RAWG API key in browser code._

_============================================================_

_7. GAME DETAILS PAGE_

_============================================================_

_Every game must have a dedicated details page containing:_

_- Cover image_

_- Background artwork_

_- Title_

_- Description_

_- Release date_

_- Genres_

_- Tags_

_- Platforms_

_- Developers_

_- Publishers_

_- Screenshots_

_- Official website_

_- Store links where available_

_- External rating where available_

_- GameLog community rating_

_- Rating distribution_

_- User reviews_

_- Friends' reviews_

_- Similar games_

_- Personal gaming status_

_- Add to wishlist_

_- Add to collection_

_- Log playtime_

_- Write a review_

_Keep external ratings separate from GameLog user ratings._

_Handle missing metadata gracefully._

_Prevent duplicate game records using stable external identifiers_

_and database constraints._

_============================================================_

_8. PERSONAL GAME LIBRARY_

_============================================================_

_Allow users to organize games using the following statuses:_

_- Wishlist_

_- Planning to play_

_- Currently playing_

_- Completed_

_- On hold_

_- Dropped_

_- Replay_

_For each library entry, support:_

_- Game_

_- User_

_- Status_

_- Personal rating_

_- Platform played on_

_- Start date_

_- Completion date_

_- Total playtime_

_- Replay count_

_- Personal notes_

_- Favorite status_

_- Visibility_

_Implement:_

_- Add a game_

_- Remove a game_

_- Update status_

_- Change rating_

_- Search personal library_

_- Sort library_

_- Filter library_

_- Bulk status updates_

_- Custom collections_

_- Public collections_

_- Private collections_

_- Shareable collection URLs_

_Prevent duplicate library entries using database-level unique_

_constraints._

_Handle concurrent updates safely._

_Implement optimistic UI updates with rollback on failure._

_============================================================_

_9. GAMEPLAY JOURNAL_

_============================================================_

_Create a gameplay logging system._

_Users should be able to record:_

_- Game played_

_- Session date_

_- Session duration_

_- Platform_

_- Session notes_

_- Progress percentage_

_- Milestones_

_- Completion events_

_Implement:_

_- Daily gaming journal_

_- Calendar view_

_- Monthly summaries_

_- Total hours played_

_- Gaming streaks_

_- Most played game_

_- Recent activity_

_- Session history_

_- Editing and deleting sessions_

_Calculate statistics from real database records._

_Handle time zones correctly._

_Prevent negative durations, invalid dates and inconsistent_

_playtime totals._

_Explain how derived totals remain consistent when sessions are_

_edited or deleted._

_============================================================_

_10. RATINGS AND REVIEWS_

_============================================================_

_Implement a complete review system._

_Features:_

_- Rating from 0.5 to 5 stars_

_- Written reviews_

_- Review editing_

_- Review deletion_

_- Spoiler warnings_

_- Spoiler reveal controls_

_- Review likes_

_- Comments_

_- Comment replies_

_- Helpful reviews_

_- Reporting inappropriate content_

_- Review sorting_

_- Review filtering_

_Support sorting by:_

_- Most recent_

_- Most liked_

_- Highest rated_

_- Lowest rated_

_Maintain:_

_- Average rating_

_- Rating distribution_

_- Total review count_

_- Like count_

_- Comment count_

_Prevent duplicate likes and duplicate ratings._

_Use database transactions where multiple records must remain_

_consistent._

_Ensure users cannot edit or delete another user's content_

_without appropriate moderation permissions._

_============================================================_

_11. SOCIAL NETWORKING_

_============================================================_

_Implement:_

_- Public user profiles_

_- Private user profiles_

_- User search_

_- Follow_

_- Unfollow_

_- Follow requests_

_- Accept and reject requests_

_- Followers list_

_- Following list_

_- Mutual follows_

_- Block users_

_- Mute users_

_- Report users_

_Create an activity feed containing:_

_- Games started_

_- Games completed_

_- Reviews published_

_- Ratings submitted_

_- Collections created_

_- New favorite games_

_- Gameplay milestones_

_Implement cursor-based pagination for the activity feed._

_Ensure blocked users and private activity are excluded from_

_feeds, searches and recommendations where appropriate._

_Explain the tradeoffs between generating feeds on read and_

_generating feeds on write._

_Implement a practical solution suitable for the current scale._

_============================================================_

_12. REAL-TIME NOTIFICATIONS_

_============================================================_

_Use Socket.IO for real-time updates._

_Create notifications for:_

_- New followers_

_- Follow requests_

_- Accepted follow requests_

_- Review likes_

_- Comments_

_- Replies_

_- Mentions_

_- Upcoming wishlist game releases_

_Support:_

_- Notification history_

_- Unread count_

_- Mark as read_

_- Mark all as read_

_- Notification preferences_

_- Reconnection handling_

_- Offline notification persistence_

_- Duplicate prevention_

_Authenticate socket connections._

_Persist notifications in PostgreSQL so users receive missed_

_notifications after reconnecting._

_============================================================_

_13. PERSONALIZED RECOMMENDATION ENGINE_

_============================================================_

_Build a real recommendation engine._

_Start with content-based filtering._

_Use available signals such as:_

_- Favorite genres_

_- Previously played games_

_- Highly rated games_

_- Game tags_

_- Developers_

_- Platforms_

_- Similar users where sufficient data exists_

_Implement:_

_- Feature extraction_

_- Feature normalization_

_- User preference vectors_

_- Game feature vectors_

_- Cosine similarity_

_- Weighted scoring_

_- Ranking_

_- Diversity_

_- Cold-start handling_

_- Exclusion of completed games where relevant_

_Display explanations such as:_

_"Because you enjoyed Hades."_

_"Based on your interest in strategy games."_

_Only generate explanations supported by actual data._

_When sufficient interaction data exists, optionally implement_

_collaborative filtering and a hybrid recommendation approach._

_Evaluate recommendation quality using appropriate offline_

_metrics, including:_

_- Precision@K_

_- Recall@K_

_- NDCG@K_

_- Catalog coverage_

_Use a proper train/test split and avoid data leakage._

_If there is insufficient real user data, use clearly labeled_

_synthetic fixtures for testing and demonstrations._

_Never present synthetic evaluation results as real user results._

_Document the mathematics, algorithm, implementation and_

_limitations in RECOMMENDATION_ENGINE.md._

_============================================================_

_14. USER ANALYTICS DASHBOARD_

_============================================================_

_Create an interactive analytics dashboard._

_Include:_

_- Total games played_

_- Games completed_

_- Games dropped_

_- Completion percentage_

_- Total playtime_

_- Average personal rating_

_- Favorite genres_

_- Most played platforms_

_- Most played developers_

_- Monthly gaming hours_

_- Yearly gaming activity_

_- Rating distribution_

_- Gaming activity heatmap_

_- Longest gaming streak_

_- Most played games_

_- Backlog size_

_- Review activity_

_Use real aggregation queries._

_Provide date-range filters._

_Use suitable charts with tooltips and accessible labels._

_Implement a personal yearly gaming recap that users can export_

_as an image._

_Allow users to export their own gaming data as CSV and JSON._

_============================================================_

_15. ADMINISTRATION AND MODERATION_

_============================================================_

_Create a separate protected admin dashboard._

_Implement:_

_- User management_

_- Account suspension_

_- Account restoration_

_- Content moderation_

_- Report management_

_- Review moderation_

_- Comment moderation_

_- Platform statistics_

_- API usage statistics_

_- Background job monitoring_

_- Audit logs_

_Record sensitive administrative actions._

_Prevent standard users from accessing admin APIs even if they_

_manually navigate to admin URLs._

_Implement proper authorization tests._

_============================================================_

_16. DATABASE DESIGN_

_============================================================_

_Design a normalized PostgreSQL database._

_Include appropriate entities such as:_

_- Users_

_- Profiles_

_- Accounts_

_- Sessions_

_- VerificationTokens_

_- PasswordResetTokens_

_- Games_

_- Genres_

_- Platforms_

_- Developers_

_- Publishers_

_- Tags_

_- GameGenres_

_- GamePlatforms_

_- GameTags_

_- LibraryEntries_

_- PlaySessions_

_- Reviews_

_- ReviewLikes_

_- Comments_

_- CommentLikes_

_- Collections_

_- CollectionGames_

_- Follows_

_- Blocks_

_- Notifications_

_- ActivityEvents_

_- Reports_

_- AuditLogs_

_Add other entities when justified._

_Implement:_

_- Primary keys_

_- Foreign keys_

_- Composite keys_

_- Unique constraints_

_- Check constraints_

_- Appropriate cascading behavior_

_- Created and updated timestamps_

_- Appropriate indexes_

_- Transactions_

_- Database migrations_

_- Seed scripts_

_- Connection pooling_

_- Concurrency handling_

_Explain:_

_- First normal form_

_- Second normal form_

_- Third normal form_

_- Many-to-many relationships_

_- Referential integrity_

_- ACID properties_

_- Transaction isolation_

_- Race conditions_

_- Index selection_

_- Query optimization_

_- N+1 query problems_

_- Optimistic concurrency control_

_Demonstrate these concepts using actual GameLog examples._

_Generate:_

_- ER diagram_

_- Relational schema_

_- Data dictionary_

_- Migration files_

_- Example SQL queries_

_- Index documentation_

_- Query execution plan analysis_

_Use EXPLAIN ANALYZE on representative queries in a safe_

_development database._

_Measure query performance before and after meaningful_

_optimizations._

_============================================================_

_17. API DEVELOPMENT_

_============================================================_

_Create a versioned REST API under /api/v1._

_Include endpoints covering:_

_- Authentication_

_- Users_

_- Profiles_

_- Games_

_- Search_

_- Library_

_- Reviews_

_- Comments_

_- Collections_

_- Play sessions_

_- Social connections_

_- Notifications_

_- Recommendations_

_- Analytics_

_- Administration_

_Implement:_

_- Consistent response formats_

_- Appropriate HTTP status codes_

_- Input validation_

_- Pagination_

_- Sorting_

_- Filtering_

_- Centralized error handling_

_- Request IDs_

_- Request size limits_

_- Idempotency where required_

_- Rate limiting_

_- API documentation_

_Generate a complete OpenAPI specification._

_Provide working Swagger documentation and a Postman collection._

_Document request and response examples for every major_

_endpoint._

_============================================================_

_18. REDIS AND PERFORMANCE OPTIMIZATION_

_============================================================_

_Use Redis where it provides measurable value._

_Possible uses:_

_- Popular game caching_

_- Game details caching_

_- Search result caching_

_- Recommendation caching_

_- Rate limiting_

_- Background job queues_

_- Real-time event coordination_

_Implement:_

_- Cache-aside pattern_

_- Appropriate TTLs_

_- Cache invalidation_

_- Cache key conventions_

_- Cache stampede prevention_

_- Graceful degradation when Redis is unavailable_

_Optimize the frontend using:_

_- Lazy loading_

_- Code splitting_

_- Image optimization_

_- Responsive images_

_- Query caching_

_- Debouncing_

_- Request deduplication_

_- Pagination_

_- Virtualized lists where justified_

_- Bundle analysis_

_Optimize the backend using:_

_- Appropriate database indexes_

_- Efficient queries_

_- Connection pooling_

_- Compression_

_- Background processing_

_- Batching_

_- Avoiding unnecessary network requests_

_Measure improvements using reproducible benchmarks._

_============================================================_

_19. BACKGROUND JOBS_

_============================================================_

_Use a dedicated worker process where appropriate._

_Implement background processing for:_

_- Verification emails_

_- Password reset emails_

_- Recommendation generation_

_- Scheduled release notifications_

_- Statistics aggregation_

_- Permitted game metadata refreshes_

_- Cleanup of expired sessions_

_Implement:_

_- Job retries_

_- Exponential backoff_

_- Idempotency_

_- Failed job handling_

_- Job monitoring_

_- Graceful shutdown_

_Ensure the selected Redis service supports the required queue_

_features._

_Provide a simpler deployment option if a separate always-on_

_worker exceeds the free hosting budget._

_============================================================_

_20. APPLICATION SECURITY_

_============================================================_

_Apply secure development principles throughout the application._

_Implement:_

_- Secure password storage_

_- Input validation_

_- Parameterized database queries_

_- Output encoding_

_- XSS prevention_

_- CSRF protection where applicable_

_- Secure cookie configuration_

_- Restricted CORS configuration_

_- Security headers_

_- Content Security Policy_

_- Authentication rate limiting_

_- Authorization checks_

_- File upload validation_

_- File size limits_

_- Dependency auditing_

_- Secrets management_

_- Sensitive log redaction_

_- Secure error handling_

_Protect personal data._

_Never commit:_

_- API keys_

_- Database passwords_

_- OAuth secrets_

_- Authentication secrets_

_- Production environment files_

_Create a comprehensive .env.example._

_Provide SECURITY.md explaining the application's defensive_

_controls and responsible vulnerability disclosure process._

_Include automated defensive tests for the application's_

_authentication, authorization, input validation and privacy_

_requirements._

_============================================================_

_21. TESTING REQUIREMENTS_

_============================================================_

_Testing is mandatory._

_Do not consider a feature complete until its important behavior_

_has been tested._

_A. UNIT TESTING_

_Test:_

_- Registration validation_

_- Login validation_

_- Password hashing integration_

_- Token expiry_

_- Rating calculations_

_- Recommendation logic_

_- Playtime calculations_

_- Search parameter validation_

_- Permission checks_

_- Cache key generation_

_- Date and timezone handling_

_B. INTEGRATION TESTING_

_Test:_

_- Registration and login_

_- Refresh and logout_

_- Database operations_

_- Adding games to a library_

_- Updating game status_

_- Wishlist operations_

_- Creating and editing reviews_

_- Review deletion_

_- Duplicate likes_

_- Follow and unfollow_

_- Private profile access_

_- Notification persistence_

_- Transaction rollback_

_- Cache invalidation_

_Use isolated test databases._

_Mock external third-party APIs where appropriate._

_C. FRONTEND TESTING_

_Test:_

_- Form validation_

_- Component rendering_

_- Loading states_

_- Error states_

_- Authentication state_

_- Search filtering_

_- Review submission_

_- Library interactions_

_- Optimistic update rollback_

_- Accessibility_

_D. END-TO-END TESTING_

_Use Playwright to simulate:_

_1. Register an account._

_2. Verify the account through a test email mechanism._

_3. Log in._

_4. Search for a game._

_5. Add it to the wishlist._

_6. Change its status to currently playing._

_7. Record a gameplay session._

_8. Complete the game._

_9. Submit a review._

_10. Follow another test user._

_11. Receive a notification._

_12. View updated analytics._

_13. Log out._

_E. CONCURRENCY TESTING_

_Verify correct handling of:_

_- Simultaneous duplicate likes_

_- Duplicate library additions_

_- Concurrent rating submissions_

_- Concurrent profile updates_

_- Duplicate background jobs_

_F. PERFORMANCE TESTING_

_Use k6 or Artillery against a local or explicitly authorized_

_staging environment._

_Measure:_

_- Requests per second_

_- Average latency_

_- P50 latency_

_- P95 latency_

_- P99 latency_

_- Error rate_

_- Cache hit rate_

_- Database query execution time_

_Test realistic workloads using seeded data._

_Do not load-test external APIs or third-party infrastructure._

_Aim for meaningful coverage of critical business logic._

_Target at least 80% coverage for core backend services where_

_practical._

_Report actual measured coverage._

_Do not create meaningless tests solely to increase coverage._

_============================================================_

_22. DOCKER AND LOCAL DEVELOPMENT_

_============================================================_

_Containerize the application._

_Create:_

_- Frontend Dockerfile_

_- Backend Dockerfile_

_- Worker Dockerfile where applicable_

_- docker-compose.yml_

_- .dockerignore_

_- Development configuration_

_- Production configuration_

_Docker Compose should support:_

_- Frontend_

_- Backend_

_- PostgreSQL_

_- Redis_

_- Background worker_

_- Local test email service_

_Implement:_

_- Multi-stage builds_

_- Non-root application users_

_- Health checks_

_- Persistent database volumes_

_- Environment variable injection_

_- Service dependency handling_

_- Graceful shutdown_

_Make local startup possible through a documented command_

_such as:_

_docker compose up --build_

_Also provide a non-Docker setup._

_My development environment is Windows with PowerShell and_

_WSL Ubuntu._

_Provide commands compatible with:_

_- Windows PowerShell_

_- WSL Ubuntu_

_- Linux_

_Create convenient scripts for:_

_- Development startup_

_- Dependency installation_

_- Database migrations_

_- Database seeding_

_- Testing_

_- Linting_

_- Formatting_

_- Production builds_

_- Local development reset_

_Never reset a production database._

_============================================================_

_23. GITHUB ACTIONS AND CI/CD_

_============================================================_

_Create a complete GitHub Actions workflow._

_On every pull request and push:_

_1. Install dependencies using the lockfile._

_2. Validate formatting._

_3. Run ESLint._

_4. Run TypeScript type checking._

_5. Validate the database schema._

_6. Start isolated PostgreSQL and Redis services._

_7. Run migrations against the test database._

_8. Run unit tests._

_9. Run integration tests._

_10. Run frontend tests._

_11. Build frontend and backend._

_12. Run critical end-to-end tests._

_13. Generate coverage reports._

_14. Build Docker images._

_15. Run dependency and container security checks._

_Configure:_

_- Dependency caching_

_- Test artifacts_

_- Coverage reports_

_- Playwright screenshots on failure_

_- Workflow concurrency control_

_- Minimal workflow permissions_

_- Timeout limits_

_- Protected deployment environments_

_Create separate workflows for CI and deployment._

_Only deploy after required checks pass._

_Configure dependency update automation._

_Document how to configure GitHub secrets and branch protection._

_Do not claim remote workflows passed unless they actually ran_

_successfully._

_============================================================_

_24. COMPLETE HOSTING AND DEPLOYMENT_

_============================================================_

_Prepare the application for complete public deployment._

_Default architecture:_

_Frontend:_

_Vercel_

_Backend:_

_Render_

_Database:_

_Neon PostgreSQL_

_Cache:_

_Compatible managed Redis provider_

_Media:_

_Cloudinary_

_Monitoring:_

_Sentry_

_Email:_

_A suitable transactional email provider_

_Before deployment, verify current service availability,_

_free-tier limits, regional availability, supported runtimes,_

_WebSocket support, inactivity policies and billing requirements._

_Design the cheapest practical working configuration._

_If a provider is unsuitable, document the reason and select a_

_compatible alternative._

_A. POSTGRESQL HOSTING_

_- Create or guide creation of a managed database._

_- Configure pooled and direct database URLs appropriately._

_- Apply production migrations safely._

_- Configure connection limits._

_- Configure SSL._

_- Document database backup and restore._

_- Add optional demonstration data separately from real data._

_B. REDIS HOSTING_

_- Configure secure Redis connectivity._

_- Verify compatibility with the chosen caching and queue tools._

_- Configure TTLs and connection limits._

_- Handle service unavailability._

_C. BACKEND HOSTING_

_- Configure production build and start commands._

_- Configure environment variables._

_- Configure port binding._

_- Configure database migrations._

_- Configure health checks._

_- Configure production logging._

_- Configure WebSocket connectivity._

_- Configure graceful shutdown._

_- Add deployment configuration files where supported._

_D. FRONTEND HOSTING_

_- Configure production build._

_- Configure frontend environment variables._

_- Configure SPA routing._

_- Configure backend API URL._

_- Configure image domains._

_- Configure caching headers._

_- Configure custom error pages._

_- Configure preview deployments where practical._

_E. AUTHENTICATION IN PRODUCTION_

_- Configure OAuth callback URLs._

_- Configure allowed origins._

_- Configure HTTPS._

_- Configure secure cookies._

_- Verify cross-origin authentication behavior._

_- Account for browser restrictions on third-party cookies._

_- Prefer a same-site API proxy or shared domain when required._

_- Verify email verification and password reset URLs._

_F. DOMAIN AND HTTPS_

_Provide instructions for:_

_- Default hosting domains_

_- Optional custom domain_

_- DNS records_

_- HTTPS certificates_

_- Frontend and API subdomains_

_Do not purchase a domain without permission._

_G. POST-DEPLOYMENT VERIFICATION_

_Verify:_

_- Homepage loads_

_- Registration works_

_- Login works_

_- Logout works_

_- Search works_

_- RAWG integration works_

_- Database writes persist_

_- Wishlist works_

_- Reviews work_

_- Images load_

_- Analytics update_

_- Notifications work_

_- Protected pages remain protected_

_- Mobile layout works_

_- Restarting the backend preserves data_

_Create DEPLOYMENT.md with every step, required account,_

_environment variable, command and troubleshooting instruction._

_Where I have already authorized deployment and access is_

_available, perform the deployment._

_Otherwise prepare every configuration file and stop only at_

_the specific step requiring my participation._

_Never invent a live deployment link._

_============================================================_

_25. MONITORING AND RELIABILITY_

_============================================================_

_Implement:_

_- Structured application logs_

_- Request IDs_

_- Error tracking_

_- Health endpoint_

_- Readiness endpoint_

_- Database connectivity checks_

_- Redis connectivity checks_

_- Background worker health checks_

_- Graceful shutdown_

_- External API timeout handling_

_- Retry policies_

_- Database backup documentation_

_- Deployment rollback procedure_

_Create:_

_- MONITORING.md_

_- TROUBLESHOOTING.md_

_- BACKUP_AND_RECOVERY.md_

_Explain how to diagnose:_

_- Failed deployments_

_- Database connection errors_

_- CORS errors_

_- Authentication failures_

_- OAuth callback errors_

_- Missing environment variables_

_- Redis connection failures_

_- Slow API responses_

_- Failed background jobs_

_- External API quota exhaustion_

_============================================================_

_26. ADDITIONAL HIGH-VALUE FEATURES_

_============================================================_

_After the core application is complete and tested, implement_

_the following features in priority order:_

_- Steam library import using official supported APIs_

_- Shareable gaming profile_

_- Public game collections_

_- Gaming compatibility score between consenting users_

_- Compare two games_

_- Upcoming release calendar_

_- Personalized yearly gaming recap_

_- Progressive Web App support_

_- Offline access to cached public game information_

_- Saved searches_

_- Custom game lists_

_- Achievement badges based on actual activity_

_- Community polls_

_- Recommendation explanations_

_Do not compromise the core application to implement optional_

_features._

_Respect external provider terms and user privacy._

_Clearly distinguish completed and deferred features._

_============================================================_

_27. DOCUMENTATION AND GITHUB PRESENTATION_

_============================================================_

_Create a professional GitHub README containing:_

_- Project name and description_

_- Problem statement_

_- Live demo link when verified_

_- Screenshots of the actual application_

_- Demo video instructions or actual recording where possible_

_- Feature list_

_- Technology stack_

_- System architecture diagram_

_- Database ER diagram_

_- API documentation_

_- Local setup_

_- Docker setup_

_- Environment variables_

_- Database setup_

_- Testing instructions_

_- CI/CD workflow_

_- Deployment instructions_

_- Performance results_

_- Security considerations_

_- Known limitations_

_- Future improvements_

_- Contribution guidelines_

_- License selection guidance_

_Use real screenshots generated from the completed application._

_Do not use fabricated screenshots or fake statistics._

_Generate Mermaid diagrams for:_

_- System architecture_

_- Database relationships_

_- Authentication flow_

_- Refresh-token flow_

_- Game search and caching flow_

_- Recommendation pipeline_

_- Review submission flow_

_- Notification delivery_

_- CI/CD pipeline_

_- Deployment architecture_

_Create the following documentation:_

_docs/_

&#x20; _ARCHITECTURE.md_

&#x20; _DATABASE.md_

&#x20; _API.md_

&#x20; _AUTHENTICATION.md_

&#x20; _CACHING.md_

&#x20; _RECOMMENDATION_ENGINE.md_

&#x20; _TESTING.md_

&#x20; _DOCKER.md_

&#x20; _CI_CD.md_

&#x20; _DEPLOYMENT.md_

&#x20; _SECURITY.md_

&#x20; _PERFORMANCE.md_

&#x20; _SYSTEM_DESIGN.md_

&#x20; _TROUBLESHOOTING.md_

_Also create:_

_- CONTRIBUTING.md_

_- SECURITY.md_

_- CHANGELOG.md_

_- .env.example_

_- Pull request template_

_- Bug report template_

_- Feature request template_

_============================================================_

_28. TEACH ME EVERY IMPORTANT CONCEPT_

_============================================================_

_I want to understand and defend this project in interviews._

_Create a comprehensive learning guide named:_

_GAMELOG_MASTER_GUIDE.md_

_Explain the project from beginner level to advanced level._

_For every major concept explain:_

_1. What it is._

_2. Why it is needed._

_3. How it works._

_4. Where it is implemented in GameLog._

_5. Which files contain the implementation._

_6. What happens internally._

_7. What could go wrong._

_8. How it is tested._

_9. What alternatives exist._

_10. How I should explain it in an interview._

_Cover the following subjects._

_FRONTEND:_

_- React component architecture_

_- Props and state_

_- Hooks_

_- useEffect_

_- useMemo_

_- useCallback_

_- Rendering and reconciliation_

_- Controlled forms_

_- Routing_

_- State management_

_- Server state_

_- Query caching_

_- Optimistic updates_

_- Responsive design_

_- Accessibility_

_- Browser rendering_

_- Event loop_

_- Promises_

_- Async/await_

_- TypeScript generics_

_- Runtime validation_

_BACKEND:_

_- Node.js architecture_

_- Event loop_

_- Express middleware_

_- HTTP lifecycle_

_- REST APIs_

_- Controllers and services_

_- Repository pattern_

_- Dependency injection_

_- Authentication_

_- Authorization_

_- JWT_

_- OAuth_

_- Cookies_

_- Sessions_

_- WebSockets_

_- Background jobs_

_- Error handling_

_- Rate limiting_

_DATABASE MANAGEMENT:_

_- SQL_

_- PostgreSQL_

_- Relationships_

_- Joins_

_- Aggregations_

_- Subqueries_

_- Normalization_

_- Indexing_

_- Transactions_

_- ACID properties_

_- Isolation levels_

_- Locks_

_- Deadlocks_

_- Race conditions_

_- Connection pooling_

_- ORM_

_- Database migrations_

_- Query execution plans_

_COMPUTER NETWORKS:_

_- DNS_

_- TCP/IP_

_- HTTP and HTTPS_

_- TLS_

_- Request and response headers_

_- Status codes_

_- Cookies_

_- CORS_

_- WebSockets_

_- Reverse proxies_

_- Load balancing_

_- CDN_

_- Client-server communication_

_OPERATING SYSTEMS:_

_- Processes_

_- Threads_

_- Concurrency_

_- Asynchronous I/O_

_- Memory management_

_- Environment variables_

_- Ports_

_- Containers_

_- Filesystems_

_- Process termination_

_SOFTWARE ENGINEERING:_

_- Requirements analysis_

_- Agile development_

_- Modular architecture_

_- SOLID principles_

_- Design patterns_

_- Git workflow_

_- Code reviews_

_- Unit testing_

_- Integration testing_

_- End-to-end testing_

_- CI/CD_

_- Technical debt_

_- Refactoring_

_- Maintainability_

_DATA STRUCTURES AND ALGORITHMS:_

_- Hash maps_

_- Sets_

_- Queues_

_- Priority queues_

_- Graphs_

_- Sorting_

_- Searching_

_- Pagination_

_- Ranking algorithms_

_- Recommendation algorithms_

_- Time complexity_

_- Space complexity_

_MACHINE LEARNING:_

_- Content-based filtering_

_- Collaborative filtering_

_- Feature engineering_

_- Cosine similarity_

_- Vector representations_

_- Cold-start problem_

_- Recommendation evaluation_

_- Data leakage_

_SYSTEM DESIGN:_

_- Horizontal scaling_

_- Vertical scaling_

_- Stateless services_

_- Database replication_

_- Partitioning_

_- Sharding_

_- Caching_

_- Message queues_

_- Event-driven architecture_

_- Eventual consistency_

_- CAP theorem_

_- Availability_

_- Fault tolerance_

_- Observability_

_Clearly distinguish concepts implemented in GameLog from_

_hypothetical future scaling strategies._

_Use diagrams, examples and actual code references._

_============================================================_

_29. INTERVIEW AND PLACEMENT PREPARATION_

_============================================================_

_Create GAMELOG_INTERVIEW_PREP.md._

_Include:_

_- 30-second project introduction_

_- 60-second project introduction_

_- 2-minute project explanation_

_- 5-minute technical walkthrough_

_- Architecture explanation_

_- Database explanation_

_- Most difficult engineering challenges_

_- Important technical decisions_

_- Tradeoffs_

_- Limitations_

_- Future scalability_

_Create at least 150 project-specific interview questions with_

_detailed answers._

_Include beginner, intermediate and advanced questions._

_Include questions such as:_

_- Why PostgreSQL instead of MongoDB?_

_- Why React?_

_- Why TypeScript?_

_- Why Redis?_

_- How does authentication work?_

_- How do refresh tokens work?_

_- How do you prevent duplicate likes?_

_- How do you handle concurrent updates?_

_- How does your recommendation system work?_

_- How do you invalidate cached data?_

_- What happens when RAWG goes down?_

_- What happens when Redis goes down?_

_- What happens when the database goes down?_

_- How do you prevent N+1 queries?_

_- How would you scale to 100,000 users?_

_- How would you scale to one million users?_

_- How do you deploy without losing data?_

_- How does your CI/CD pipeline work?_

_- What would you redesign with more time?_

_Base all answers on the actual implementation._

_Create a separate system design exercise showing how the_

_application could evolve from a student project to a large_

_gaming platform._

_============================================================_

_30. RESUME AND PORTFOLIO MATERIAL_

_============================================================_

_Create RESUME_BULLETS.md containing:_

_- Three ATS-friendly resume bullets_

_- Five alternative technical resume bullets_

_- A backend-focused version_

_- A full-stack-focused version_

_- A DevOps-focused version_

_- An ML-focused version_

_- A short GitHub description_

_- A LinkedIn project description_

_- A portfolio website description_

_Use only verified functionality and measured results._

_Where possible, include:_

_- Number of implemented API endpoints_

_- Number of database entities_

_- Number of automated tests_

_- Actual test coverage_

_- Measured API latency_

_- Measured caching improvements_

_- Measured database optimization results_

_- Deployment status_

_Do not invent numerical improvements._

_Do not claim production traffic, real users or business impact_

_without evidence._

_Provide reproducible commands for every reported technical metric._

_============================================================_

_31. IMPLEMENTATION MILESTONES_

_============================================================_

_Execute in this order:_

_Phase 0: Existing repository audit and planning_

_Phase 1: Project initialization and workspace setup_

_Phase 2: Database design and migrations_

_Phase 3: Authentication and authorization_

_Phase 4: Design system and frontend foundation_

_Phase 5: RAWG integration and game discovery_

_Phase 6: Game details and personal library_

_Phase 7: Wishlist and gameplay journal_

_Phase 8: Reviews, ratings and comments_

_Phase 9: Social networking and activity feed_

_Phase 10: Real-time notifications_

_Phase 11: Recommendation engine_

_Phase 12: Analytics dashboard_

_Phase 13: Administration and moderation_

_Phase 14: Redis caching and background processing_

_Phase 15: Security review and reliability improvements_

_Phase 16: Comprehensive automated testing_

_Phase 17: Docker and containerization_

_Phase 18: GitHub Actions and CI/CD_

_Phase 19: Hosting and deployment_

_Phase 20: Performance benchmarking_

_Phase 21: Optional advanced features_

_Phase 22: Documentation and screenshots_

_Phase 23: Interview preparation and resume material_

_Phase 24: Final end-to-end verification_

_Write relevant tests during every phase._

_After each phase:_

_- Update TASKS.md._

_- Update PROGRESS.md._

_- Run relevant tests._

_- Fix discovered errors._

_- Run type checking._

_- Verify affected functionality._

_- Record remaining limitations._

_- Explain the concepts implemented._

_- Record the next milestone._

_Make logical local Git commits when authorized and available._

_Never push to a remote repository without authorization._

_If the context window becomes full, preserve a complete_

_continuation record in PROJECT_STATE.md containing:_

_- Completed features_

_- Current architecture_

_- Important file locations_

_- Current phase_

_- Verified test results_

_- Known bugs_

_- Remaining tasks_

_- Required credentials_

_- Exact next steps_

_Resume from this record in subsequent sessions._

_============================================================_

_32. FINAL ACCEPTANCE CRITERIA_

_============================================================_

_The project is complete when:_

_\[ ] Fresh installation succeeds._

_\[ ] All required dependencies are documented._

_\[ ] Database migrations work on an empty database._

_\[ ] Seed data works._

_\[ ] Registration and authentication work._

_\[ ] RAWG integration works with valid credentials._

_\[ ] Game search and filtering work._

_\[ ] Wishlist operations work._

_\[ ] Library management works._

_\[ ] Reviews and ratings work._

_\[ ] Social functionality works._

_\[ ] Privacy controls work._

_\[ ] Notifications work._

_\[ ] Recommendations work._

_\[ ] Analytics use actual database records._

_\[ ] Admin functionality is protected._

_\[ ] Frontend works on mobile and desktop._

_\[ ] No unintended placeholder buttons remain._

_\[ ] No hardcoded secrets exist._

_\[ ] TypeScript checks pass._

_\[ ] Lint checks pass._

_\[ ] Unit tests pass._

_\[ ] Integration tests pass._

_\[ ] End-to-end tests pass._

_\[ ] Production build succeeds._

_\[ ] Docker setup works._

_\[ ] CI/CD workflows are configured._

_\[ ] Remote CI results are verified where accessible._

_\[ ] Deployment configuration is complete._

_\[ ] Live deployment is verified when authorized._

_\[ ] Documentation is complete._

_\[ ] Architecture diagrams are accurate._

_\[ ] Screenshots reflect the real application._

_\[ ] Performance results are reproducible._

_\[ ] Interview preparation guide is complete._

_\[ ] Resume bullets are factually supported._

_At the end, provide a final report containing:_

_1. What was implemented._

_2. What was tested._

_3. What passed._

_4. What failed._

_5. What remains blocked._

_6. How to run the application locally._

_7. How to access the deployed application._

_8. How to maintain the application._

_9. How to demonstrate it to recruiters._

_10. What I should study before an interview._

_Do not declare the project complete if important acceptance_

_criteria remain outstanding._

_Begin now by inspecting the workspace and existing repository._

_Create the implementation plan and immediately start executing it._
