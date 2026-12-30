const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const SCALES = [[10_000_000, 'Crore'], [100_000, 'Lakh'], [1000, 'Thousand'], [100, 'Hundred']];

function words(n) {
  for (const [size, name] of SCALES) {
    if (n >= size) return `${words(Math.floor(n / size))} ${name}${n % size ? ` ${words(n % size)}` : ''}`;
  }
  return n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`;
}

// 1.17 -> "One Rupee And Seventeen Paisa Only" (Pakistani lakh/crore)
export function amountInWords(amount) {
  const paisa = Math.round(amount * 100);
  const rupees = Math.floor(paisa / 100);
  const rest = paisa % 100;
  const main = `${words(rupees) || 'Zero'} ${rupees === 1 ? 'Rupee' : 'Rupees'}`;
  return `${main}${rest ? ` And ${words(rest)} Paisa` : ''} Only`;
}
