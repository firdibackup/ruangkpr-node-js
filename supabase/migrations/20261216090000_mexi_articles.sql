-- The product is now called Mexi. Only the seeded articles change here: the email functions keep the old name,
-- because everything about email is on hold.
update public.articles
   set doc = jsonb_set(doc, '{body}', replace((doc -> 'body')::text, 'Maxi', 'Mexi')::jsonb),
       updated_at = now()
 where id in ('art_fixed-vs-floating', 'art_biaya-tersembunyi')
   and (doc -> 'body')::text like '%Maxi%';
