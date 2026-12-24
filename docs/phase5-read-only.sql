-- Phase 5 review only. Run privately on a pre-archive schema. Do not commit result rows.
-- Candidate matches require human review. No score alone identifies an outing.
with cards as (
 select r.*, c.name, c.tees, i.course_name,
   (select count(*) from jsonb_array_elements_text(to_jsonb(r.scores)) h(v) where v is not null) filled
 from public.golfiq_rounds r
 left join public.golfiq_courses c on c.id=r.course_id
 left join public.golfiq_round_imports i on i.id=r.import_id
), candidates as (
 select r.user_id,r.played_on, r.id as round_id,r.import_id current_import,i.id candidate_import,
    r.course_id,i.course_name,i.tees,
    (select count(distinct h->>'hole') from jsonb_array_elements(i.parsed::jsonb->'round'->'holes_detail') h
       where (h->>'hole')::int between 1 and r.holes and (h->>'score')::numeric =
       (to_jsonb(r.scores)->>((h->>'hole')::int-1))::numeric) matched,
    (select count(distinct d.hole) from public.golfiq_putting_details d where d.import_id=i.id and d.user_id=r.user_id) putting_holes
 from public.golfiq_round_imports i join cards r on r.user_id=i.user_id and r.played_on=i.played_on
 where not exists(select from cards x where x.import_id=i.id)
 and i.gross_score=r.gross and i.net_score=r.net and i.holes=r.holes
)
select 'review additional source' reason,played_on,round_id,current_import,candidate_import,course_id,course_name,tees,matched,putting_holes from candidates
union all
select case when coalesce(r.gross,0)=0 and filled=0 then 'review empty or aggregate' else 'review repeated date' end,
 r.played_on,r.id,r.import_id,null,r.course_id,r.course_name,r.tees,null,null
from cards r where (coalesce(r.gross,0)=0 and filled=0) or exists(
 select from cards x where x.user_id=r.user_id and x.played_on=r.played_on and x.id<>r.id)
order by 2,1;
