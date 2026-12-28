/** Quotation marks and dashes the way the app shows them. Same length as before, so places in the text still fit. */
export const norwegian = text => text
  .replace(/[“”]/g, '"')
  .replace(/"([^"]*)"/g, '«$1»')
  .replace(/ - /g, ' – ')
  .replace(/(\d)-(?=\d)/g, '$1–')
