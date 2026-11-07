import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { adminApi, AdminReview, apiError } from "../adminApi";
import { AdminPage, ConfirmAction, day, EmptyRows, ErrorRows, FilterPills, LoadingRows, Panel, SearchInput, Toolbar, useLoad } from "../kit";

type Filter = "ALL" | "LOW" | "MID" | "HIGH";

const Stars = ({ n }: { n: number }) => (
  <span className="inline-flex" aria-label={`${n} out of 5`}>
    {Array.from({ length: 5 }, (_, i) => (
      <Star key={i} className={i < n ? "h-4 w-4 fill-warning text-warning" : "h-4 w-4 text-muted-foreground/30"} />
    ))}
  </span>
);

/** Moderation: every rating people have left. Deleting one recalculates the person's average. */
const AdminReviews = () => {
  const { data, loading, error, reload } = useLoad(() => adminApi.reviews());
  const reviews = useMemo(() => data ?? [], [data]);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [query, setQuery] = useState("");
  const [deleting, setDeleting] = useState<AdminReview | null>(null);

  const band = (r: AdminReview): Filter => (r.rating <= 2 ? "LOW" : r.rating === 3 ? "MID" : "HIGH");
  const count = (f: Filter) => reviews.filter((r) => band(r) === f).length;
  const shown = reviews
    .filter((r) => filter === "ALL" || band(r) === filter)
    .filter((r) => {
      const q = query.trim().toLowerCase();
      return !q || [r.comment, r.reviewer?.name, r.reviewee?.name, r.ride?.source, r.ride?.destination].some((v) => v?.toLowerCase().includes(q));
    });
  const average = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0;

  return (
    <AdminPage
      title="Reviews"
      description={reviews.length ? `${reviews.length} reviews, ${average.toFixed(1)} stars on average. Remove anything abusive or fake.` : "Ratings people leave after shared trips."}
      onRefresh={() => reload(true)}
      refreshing={loading}
    >
      <Panel>
        <Toolbar>
          <FilterPills<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: "ALL", label: "All", count: reviews.length },
              { value: "LOW", label: "1-2 stars", count: count("LOW") },
              { value: "MID", label: "3 stars", count: count("MID") },
              { value: "HIGH", label: "4-5 stars", count: count("HIGH") },
            ]}
          />
          <SearchInput value={query} onChange={setQuery} placeholder="Search comment, person or city" />
        </Toolbar>
        {error ? (
          <ErrorRows message={error} onRetry={() => reload()} />
        ) : loading ? (
          <LoadingRows />
        ) : shown.length === 0 ? (
          <EmptyRows title="No reviews here" />
        ) : (
          <ul className="divide-y">
            {shown.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:px-5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Stars n={r.rating} />
                    <span className="text-sm">
                      <Link to={`/admin/users?open=${r.reviewer?.id}`} className="font-medium hover:text-primary hover:underline">
                        {r.reviewer?.name}
                      </Link>
                      <span className="text-muted-foreground"> rated </span>
                      <Link to={`/admin/users?open=${r.reviewee?.id}`} className="font-medium hover:text-primary hover:underline">
                        {r.reviewee?.name}
                      </Link>
                    </span>
                  </div>
                  {r.comment ? <p className="mt-1.5 text-sm">{r.comment}</p> : <p className="mt-1.5 text-sm italic text-muted-foreground">No comment</p>}
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {r.ride ? (
                      <Link to={`/admin/rides?open=${r.ride.id}`} className="hover:text-primary hover:underline">
                        {r.ride.source} to {r.ride.destination}
                      </Link>
                    ) : null}
                    {r.createdAt ? ` · ${day(r.createdAt)}` : ""}
                  </p>
                </div>
                <Button size="sm" variant="outline" className="self-start text-destructive hover:text-destructive" onClick={() => setDeleting(r)}>
                  <Trash2 /> Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <ConfirmAction
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Remove this review?"
        description={
          <p>
            {deleting?.reviewer?.name}'s {deleting?.rating}-star review of {deleting?.reviewee?.name} is deleted and {deleting?.reviewee?.name}'s average
            rating is recalculated.
          </p>
        }
        confirmLabel="Remove review"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await adminApi.deleteReview(deleting.id);
            toast.success("Review removed");
            reload(true);
          } catch (e) {
            toast.error(apiError(e, "Couldn't remove the review"));
          }
        }}
      />
    </AdminPage>
  );
};

export default AdminReviews;
