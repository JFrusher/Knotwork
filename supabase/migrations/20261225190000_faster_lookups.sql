-- Speed only: who can read or change what stays the same.
--
-- 1. An index for every foreign key that had none, so deleting an account or a
--    wedding does not read whole tables to find the rows that point at it.
-- 2. `(select auth.uid())` in place of `auth.uid()`, so Postgres asks who is
--    signed in once per query, not once per row.

create index if not exists feedback_user_id on public.feedback (user_id);
create index if not exists helper_links_published_by on public.helper_links (published_by);
create index if not exists invites_created_by on public.invites (created_by);
create index if not exists invites_wedding_id on public.invites (wedding_id);
create index if not exists mail_sends_sent_by on public.mail_sends (sent_by);
create index if not exists rsvp_links_published_by on public.rsvp_links (published_by);
create index if not exists supplier_links_published_by on public.supplier_links (published_by);
create index if not exists wedding_documents_updated_by on public.wedding_documents (updated_by);
create index if not exists wedding_shares_published_by on public.wedding_shares (published_by);
create index if not exists wedding_signoffs_approved_by on public.wedding_signoffs (approved_by);

alter policy "a user can read invites they created" on public.invites
  using ((created_by = (select auth.uid())));
alter policy "owners add to their library" on public.library_items
  with check ((owner = (select auth.uid())));
alter policy "owners read their library" on public.library_items
  using ((owner = (select auth.uid())));
alter policy "owners remove from their library" on public.library_items
  using ((owner = (select auth.uid())));
alter policy "planners keep their own bills" on public.planner_bills
  using ((owner = (select auth.uid())))
  with check (((owner = (select auth.uid())) AND (EXISTS ( SELECT 1
   FROM planner_clients c
  WHERE ((c.id = planner_bills.client_id) AND (c.owner = (select auth.uid())))))));
alter policy "planners keep their own brand" on public.planner_brands
  using ((owner = (select auth.uid())))
  with check ((owner = (select auth.uid())));
alter policy "planners keep their own calendar link" on public.planner_calendar
  using ((owner = (select auth.uid())))
  with check ((owner = (select auth.uid())));
alter policy "planners keep their own clients" on public.planner_clients
  using ((owner = (select auth.uid())))
  with check ((owner = (select auth.uid())));
alter policy "planners read their own enquiries" on public.planner_enquiries
  using ((owner = (select auth.uid())));
alter policy "planners keep their own messages" on public.planner_messages
  using ((owner = (select auth.uid())))
  with check ((owner = (select auth.uid())));
alter policy "planners keep their own photos" on public.planner_page_photos
  using ((owner = (select auth.uid())))
  with check ((owner = (select auth.uid())));
alter policy "planners keep their own page" on public.planner_pages
  using ((owner = (select auth.uid())))
  with check ((owner = (select auth.uid())));
alter policy "planners keep their own payment details" on public.planner_payment
  using ((owner = (select auth.uid())))
  with check ((owner = (select auth.uid())));
alter policy "planners keep their own recipe" on public.planner_recipe
  using ((owner = (select auth.uid())))
  with check ((owner = (select auth.uid())));
alter policy "planners keep their own suppliers" on public.planner_suppliers
  using ((owner = (select auth.uid())))
  with check ((owner = (select auth.uid())));
alter policy "planners see their quote links" on public.quote_links
  using ((owner = (select auth.uid())));
alter policy "planners share their own quotes" on public.quote_links
  with check (((owner = (select auth.uid())) AND (EXISTS ( SELECT 1
   FROM planner_bills b
  WHERE ((b.id = quote_links.bill_id) AND (b.owner = (select auth.uid())) AND ((b.content ->> 'kind'::text) = 'quote'::text))))));
alter policy "planners withdraw a link nobody has accepted" on public.quote_links
  using (((owner = (select auth.uid())) AND (accepted_at IS NULL)));
alter policy "the planner asks" on public.wedding_questions
  with check ((EXISTS ( SELECT 1
   FROM wedding_members m
  WHERE ((m.wedding_id = wedding_questions.wedding_id) AND (m.user_id = (select auth.uid())) AND (m.role = ANY (ARRAY['planner'::text, 'assistant'::text]))))));
alter policy "the planner takes a question back" on public.wedding_questions
  using ((EXISTS ( SELECT 1
   FROM wedding_members m
  WHERE ((m.wedding_id = wedding_questions.wedding_id) AND (m.user_id = (select auth.uid())) AND (m.role = ANY (ARRAY['planner'::text, 'assistant'::text]))))));

-- 3. Finding one person's weddings (every sign-in) by index: the only
--    `user_id` index so far covered partners, not planners or assistants.
create index if not exists wedding_members_user_id on public.wedding_members (user_id);
