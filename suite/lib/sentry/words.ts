/**
 * The words an error report may carry. Any other word in a message is cut out,
 * which is what keeps names, addresses and diets out wherever the error happened.
 *
 * Add the word a report turned out to need. Never add one that is also
 * somebody's name (will, may, mark, rose, grace, bill, hope, summer, june).
 */
export const WORDS = new Set(
  `a abort aborted access account accounts action add after again all allowed already an and anonymous answer answered answers any api app apple argument array assets assigned assignment assistant async at attempt auth authorization await
  backup bad be because been before begin being below between big binary bind blob block blocked body booklet boolean both browser buffer bug build busy but by byte bytes
  cache call callback called can cancel cancelled cannot canvas card cards catch caught cause certificate change changed channel character check chunk circular claim claude client clipboard clone close closed code column com commit component config conflict connect connection console constraint construct constructor contains content context convert cookie copy correct could count countdown create created credential cron cross csv current cursor
  data database date day days db deadline decode default defined delegation delete deleted denied deploy deployment descriptor design destroyed detail details device dialog did different directory disabled dispatch div do document does dom done download draft duplicate during
  each edit effect element email empty enabled encode encoding end engine entry env environment eof error errors etag eu event every example exceed exceeded except exception execute exist exists expected expired export expression extension external
  fail failed failing failure false fetch field fields file files filter find finish finished first fk flow folder font fonts for forbidden foreign form format found frame from frozen function future
  gateway gave generate get given global gmail google got grant group groq guest guests
  handle handler has hash have header headers health heap height held helper helpers history hook host household how html http https hydrate hydration
  id identifier idle ids if ignore illegal image impersonate implemented import imposition in include includes incorrect index indexed info initial initialization input insert insufficient int integer integrity internal interrupted invalid invitation invite invocation invoke is issue it item items iterable
  javascript job join json just jwt
  key keys kind knotwork
  label lane large last layout left length less level library limit line link links list listener load loaded loading local locale lock locked log login long lookup lost
  mail make malformed manifest many map maximum mcp media member members memory merge message metadata method microsoft migration mime minified minimum mismatch missing mode model module money more most mount move must mutation
  name named namespace navigation near network new next no node nodes none not note nothing now null number
  object of off offline ok old on one only open opened operation operator option options or order origin other out outlook output outside over overflow own owner
  package page pages paint panel parameter parameters params parse parser parsing part password path payload pdf pending people permission permitted phone photo picker piece pipe place plan planner png policy port position post postgres pre present previous primary print private process promise property protocol provider proxy public publish published push put
  query question queue quota
  range rate react read reading readonly ready reason received record recursion redirect reduce ref refresh refused register reject rejected relation release reload remove removed render rendered rendering replace reply report request require required reset resolve resource response rest restore result retention retry return returned returns revoked right role rollback room root route row rows rls rpc rsvp run running
  same sandbox save saved saving schema scope script seat seating second security select selector send sent sentry sequence serialize server service session set settings setup share sheet should side sign signal signature since site size slice socket source space sql ssl stack stale start state stationery status still storage store stream string stringify structured style submit subscribe success such suite supabase supplier suppliers support supported suspense sweep symbol sync syntax system
  table tables tag target task team template terminated terms text than that the their them then there these they this thread threw throw thrown ticket time timed timeline timeout tls to token too tool total transaction transfer tree trigger true try two type types typeerror
  unable unauthorized undefined unexpected unhandled unique unknown unmounted unreachable unsupported until unterminated up update updated upgrade upload uri url usable usage use used user users using utf uuid
  valid validation value values version via view violates violation visit
  wait waiting was web website webpack wedding weddings were when where which while who whose width window with within without worker would write wrong
  yet you your zod zone
  about above accepting added address another are as ask asking board boxes budget bundled calculator calendar calibration captured ceremony charis choice choose collection configured couple couldn cover crew doesn don draw drawing drinks duplex embed endpoint enough eval exception family fit folded four give go goes gone here hold home hour icon images inbox inside its joined jpeg keeping kept least lib live longer made mm moment moments multiple n need needs opening pack passkeys person photos pick picture please printed printer printers profile properties providers putting qr quote reach reached reader really refusing relinking replacing replies resend restoring rule s sample say says secret sending sheets shorten shots signed single small so started starting stopped stray supply svg t test theirs those tiled took tools ts ttc under uploaded uploader uploading waits whole wide with won wrapped wraps`.split(/\s+/),
);
