// Every collection the app stores. Adding a name here is all a new collection needs (memory, JSON file and PostgreSQL).
export const COLLECTIONS = ['institutions', 'users', 'questions', 'jobs', 'applications', 'events', 'rsvps', 'projects', 'facultyRequests', 'mentorships', 'slots', 'messages', 'groups', 'posts', 'announcements', 'thanks', 'audit', 'progress', 'reports', 'pledges',
  'notifications', 'intros', 'blocks', 'endorsements', 'tokens', 'activity', 'feedback', 'contacts', 'history', 'items', 'responses', 'reviews', 'enrolments', 'redemptions', 'apiKeys', 'webhooks', 'dismissed', 'todos', 'photos'];
export function ensureShape(d) { COLLECTIONS.forEach((k) => { d[k] ||= []; }); d.resumes ||= {}; d.meta ||= { version: 2 }; return d; }
