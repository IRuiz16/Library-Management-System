## Ameera 
## Conversation 1 – Authentication
**Project Area:** Authentication
**Stage:** Implementation and debugging
**Tool:** ChatGPT
**Task:** Update librarian authentication to support the email login
**Status:** Revised

#### Problem
After updating the schema to include emails for librarians, I had AI update the frontend to allow librarians to log in. I wanted librarians to have a way to login via email like users. I also think it would make more sense for a librarian account to be generated via email. The problem was that I updated the schema, but any time I attempted to run the code, I would receive errors saying things like login_id: Input should be a valid integer error. 

#### AI contribution
ChatGPT helped review the authentication route, login request model, and librarian controller to identify potential inconsistencies in how login credentials were processed. AI also created the frontend that I was working with. I also had AI create the console comments that I wanted to use.  

#### My contribution
I provided the existing backend code, reviewed the suggested changes, and decided how the login functionality should work with the existing session-based authentication system. Additionally, I attempted to fix the problem myself initially. I told AI what I have already done and how things had connected. I explained that I updated the staff table to use emails. The issue here was that I had not reran the migrating table or reran the initial SQL file. As a result, the database was working with a different schema and couldn't access the columns I was wanting. I initially thought the issue was with the frontend code that AI had written itself, which was why I decided to use AI to rework it. I then realized that although the route and controller were connected, they had used the previous id version, and not the version with email. I then updated those, but was still getting issues about the database not being connected to the server, which had me confused. I attempted to debug using the terminal and the codes listed there. I then tried to the use the actual console and see if it was getting different results. I pushed some logs up there with AI and used the information displayed to update parts of my code. At the end, I realized that although the fixes I made were part of this problem, I still hadn't reran the tables as a migration. I decided to then alter the staff table. Since this was early on, I chose to alter the table initially. I later on changed the actual SQL file to start with emails already part of the table so it will be there on start for people using the README to create the table. 

#### Verification
I tested the librarian login endpoint and checked whether the application correctly authenticated the librarian. I also used the console to ensure everything checked out and that the user could log in as a reader still, log in as a librarian via id, and log in as a librarian via email.

#### Lesson learned
When updating the schema, make sure to update the changes and rerun sql files that add or alter previous tables. The reason for this bug was primarily because I had pushed and pulled changed after altering my table, but alterations weren't reflected on the version of the data that was stored on the repo. 

#### Conversation
- Me: I updated library_service.py to authenticate librarian using email or an id. It takes in an identifier now. 
This is my current authentication query.
....
Update the librarian login in the frontend to allow the submit button to call signInLibrarian using loginId or email, not just loginId. I'm currently getting an error that says loginId must be a valid int value.

- AI: Replace your submit function with 
....
This tries librarian authentication first. If credentials don't fit for a librarian, then it tries reader authentication.
Additionally, update the login label
....
Make sure api.js is updated
....

- Me: I just wrote 34 and the password. I received INFO:     127.0.0.1:56784 - "POST /api/librarian/login HTTP/1.1" 422 Unprocessable Content

- AI:
FastAPI received the login request but the data doesn't match the backend.
Check librarian_route.py
Check api.js
Restart

- Me: This is my current librarian_route.py. I have it configured to take in an identifier, which matches service and my controller.

- AI:
Your librarian_route.py looks correct. 
Open library website, press F12, select Network. Click request, open payload. Tell me what displays, what error is there

**Etc. I tried some other things and ensured my code was correct. I then realized I needed to rerun setup.sql and it was fixed.**

#### Conversation 2 – Push Staff-Management up to main
**Project Area:** Bug fix and correct branch pushe
**Stage:** Merge branches
**Tool:** ChatGPT
**Task:** Merge Staff-Management into Main
**Status:** Rejected

#### Problem
Before merging into main, a branch merged with library-management instead of staff-management. As a result, changes on staff-management weren't completely relayed on the main branch. Further changes were made and eventually, some things got moved over manually. 

#### AI contribution
I asked AI to merge 2 branches from the GitHub repository. It asked for a zip of both branches and then generated a new merged version. 

#### My contribution
I attempted to manually cherry-pick the things to add. There were lots of small things that got changed, meaning a lot of files needed to be changed. However, when I updated the login authentication so that it again allowed emails for librarians, it started breaking the frontend and also did not contain the fine-payment parts. Staff-management covered staff creation, email login, active holds, checkouts, returns, etc. The current branch on main had many of these things manually added after merging, but did not show the staff-management page, which showed all staff and created new members. Additionally, the holds weren't synched to readers, which staff-management had previously fixed.

#### Verification
I tested the new zipfile by running tests and ensuring all were valid. Additionally, I ran the code and tested edge cases and logging in for readers and librarians, testing all functionality. I tested search_books, loan payment, staff creation, login, checkout, return, active hold, etc. 

#### Lesson learned
It's important to double check before merging and also ensuring all results make sense. This could have been avoided if I checked the current status of main more thoroughly before the presentation.

#### Conversation
- Me: I am looking at 2 different branches. Main and staff-management were meant to be merged, but a different branch accidentally was. Now, I tried to manually merge them, but I notice that SearchBooks are substantially different. Since this is primarily frontend, merge these 2 to include both. 
....

- AI:
Here is the merged version. It combined both versions while keeping features from each
1. Uses the externally supplied catalog when available, otherwise uses useCatalog.
2. Keeps reader fine restrictions (hold_blocked).
3. Keeps hold cancellation and the reservations list.
4. Keeps navigation to profile and books.
5. Keeps search, filters, book details, and hold functionality.

- Me: I'm looking at the code and it seems you added external and useCatalog. You also added cancel for hold, and holdblocked for payment restrictions. Why are the 2 versions so different?

- AI: SearchBooks receives its catalog state and actions as props. In staff-management, it initialized the hook itself, making it more independent. They became different because ReaderDashboard shares the same catalog state between Search Books and Books page in main. In staff-management, the dashboard was reorganized. It uses ReaderLoans, instead of ReaderBooks. SearchBooks manages its own catalog. They were developed around different reader-dashboard designs.

- Me: I've manually changed the api, features, and data folders from the 2 branches. There are still many changes between the 2. Also, the current state of main no longer uses emails for staff. The holds are no longer synced either. I decided to create a file using diff --git, summarize the differences.
....

- AI: This section of the diff is important because it shows changes to librarian login, staff management, database compatibility, and testing. 
auth.js previously
....
now
....
What changed?
....
librarian.js previously
....
Now
....
What changed?
....
Etc.

- Me: Okay, I attempted to merge most of these branches. Create a merged version based on the changes listed above. I want to compare.

- AI: Okay. I can't access the code itself. Create 2 zip files and I will develop a merged zip that you can test.

- Me: Here are the 2 zips.
....

- Me: This commit afterwards attempts to cherry pick staff-management. Let me know if all main functionality is there. I've also tested the code and it seems to work, but looking at the code itself, is anything missing? 
Commit: ....

- AI: Main cntains the staff management page and the ability to create librarian accounts now. It also contains a list of existing staff, backend staff creation, database migration, validation, etc. Core functionality is there. 

**We ended up rejecting the changes here and instead cherry-picked the main changes. This is mainly because, although AI correctly created a Zip that fixed all of the merges, we wanted to keep the repo as similar to the standing it was in during the presentation. We didn't want to rewrite majority of the setup and only moved over main parts. With more time, we could implement these changes more properly, but it was a last minute issue.**

## Conversation 3 - Update Frontend
**Project Area:** Connect frontend to backend
**Stage:** Show backend changes on frontend
**Tool:** ChatGPT
**Task:** Update frontend
**Status:** Accepted

#### Problem
I made some changes to the backend, specifically, I created a new table that allows for staff creation and displays all staff. I can't see any of these changes on the frontend though, since there is no staff management page. 

#### AI contribution
AI was in charge of the frontend, so this was mainly done by AI. 

#### My contribution
I worked on the backend part and wrote the controller and routes already so they could easily be added to the frontend. I just needed AI to add a page for this so it displayed it nicely. 

#### Verification
I tested functionality of my backend using the docs page, making sure the responses and requests produced results that were expected. I also then checked the same functions on the actual GUI after AI created it. 

#### Lessons learned
AI is extremely useful when creating a frontend. 

#### Conversation
- Me: I've implemented an initial backend. I'm using fastAPI and I have a controller and route for my librarian side. Currently, I don't have a frontend created for the library side, I only have it for the reader side. I don't want to change the backend, but I want to add functionality for these queries on the user side.
....

- AI: Since you already have a controller and route, we should build on the existing structure. 
....

- Me: This is my curent controller, I have these functions and would like to add user functionality.
....

- AI: Perfect, since you already have the backend connected correctly, we don't need new routes or controllers. Current structure is good. Existing backend is already connected. The api.js needs a few changes. Add functionality for library sign in.
....
Your frontend should also have functions for the other routes created. Add these to api.js

- Me: Great, these look good. Now update app.jsx to add functionality for these functions. 
....
This is app.jsx currently

- AI: Frontend is already structured pretty well. We need to make sure the data uses the FastAPI and not the demo data. Update
....
To 
....
Your SQL query already returns, use them in your frontend.
....

**Etc. I kept the changes that AI made on my frontend and applied them to my application. I then double checked functionality and it worked well.**