# AI log

**Why a surf school?**

I've always wanted to surf, but I've never dared because I'm scared. I spend my summers in the north of Spain, I love watching people surf, and every summer I go to the Pantín Classic in Galicia to watch the pros. I like the idea of a school where people learn young so they don't get scared, like I did. I do wakeboarding and water skiing, so it doesn't feel that different. It brings together everything I love: the sea, the beach, the north and summer.

**What I did myself?**

I chose the business (a surf school) after asking for more ideas than the first three. I created my GitHub account and the public marea-crm repository. On Supabase I created an organization and a project, ran the database schema in the SQL Editor and copied the Transaction pooler connection string, keeping the password private. On Vercel I connected my GitHub, imported the repo, added the DATABASE_URL and ADMIN_TOKEN variables and deployed it. Then I loaded the data from the admin page and ran the identity resolution. When the site didn't load, I tested each page, described the errors to the AI, ran a fix script and a diagnostic query in Supabase, and kept checking until everything worked.

**What went wrong?**

Everything worked on the computer where it was built, but not once it was online. First, the identity resolution step (step two) froze without any error. It was making about 500 separate calls to the database, one per new person, which was too slow for the free Vercel plan, so it was cut off. We changed it to do everything in one go, and it then processed all 7,761 rows into 473 people. Second, most pages wouldn't open. A diagnostic query in Supabase showed the database was answering fine, so the problem was the connection between Vercel and Supabase when a page sent several queries at once. Making them run one at a time fixed it. My lesson: "it works locally" doesn't mean it works in production.

**Working with AI**

It was really fun and, above all, surprising. It also showed me its limits in useful ways. It told me not to paste my database password in the chat, and it warned me that uploading the files by dragging them into GitHub would lose the commit history. When something broke, it didn't always guess right the first time, and we needed a few tries and some checks before the real cause showed up. I'm more and more surprised by what AI can do, and by what we can do if we know how to use it. But I also saw that I need to understand the result myself. That's why I have to explain the identity rule in my own words.d plus a link table makes those decisions visible and reversible.
