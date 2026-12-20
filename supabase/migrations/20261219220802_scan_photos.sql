-- Step 5: save scan photos. A signed-in user can add pictures to their own folder in the
-- card-art bucket (scans/<their user id>/...). The first scan of a card makes its photo the
-- card's art. No update or delete yet: every photo gets a new name.

create policy "card art: add scan photos to my folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'card-art'
    and (storage.foldername(name))[1] = 'scans'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );
