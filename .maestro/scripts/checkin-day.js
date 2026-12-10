// The store seed's check-in 8 weeks in (src/data/storeWorld.ts): the Sunday three weeks before
// this week's, on the phone's calendar, as YYYY-MM-DD.
var d = new Date();
d.setDate(d.getDate() - d.getDay() - 21);
var pad = function (n) {
  return (n < 10 ? '0' : '') + n;
};
output.checkin = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
