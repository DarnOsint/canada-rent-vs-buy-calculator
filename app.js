/* ===== Canadian Rent vs Buy Calculator — app.js ===== */

(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);

  /* -------------------------------------------------- */
  /*  CMHC Mortgage Default Insurance                    */
  /* -------------------------------------------------- */
  function cmhcPremiumRate(ltv) {
    // LTV = loan-to-value ratio as a decimal (e.g. 0.90)
    // CMHC insurance required when down payment < 20%
    if (ltv <= 0.65) return 0.006;
    if (ltv <= 0.75) return 0.017;
    if (ltv <= 0.80) return 0.024;
    if (ltv <= 0.85) return 0.028;
    if (ltv <= 0.90) return 0.031;
    if (ltv <= 0.95) return 0.04;
    return 0; // shouldn't happen — max insured is 95%
  }

  /* -------------------------------------------------- */
  /*  Provincial Land Transfer Tax                       */
  /* -------------------------------------------------- */
  function landTransferTax(price, province, firstTimeBuyer) {
    let tax = 0;
    let rebate = 0;

    switch (province) {
      case "ON": {
        // Ontario marginal rates
        const brackets = [
          [55000, 0.005],
          [250000, 0.01],
          [400000, 0.015],
          [2000000, 0.02],
          [Infinity, 0.025],
        ];
        let remaining = price;
        let prev = 0;
        for (const [limit, rate] of brackets) {
          const taxable = Math.min(remaining, limit - prev);
          if (taxable <= 0) break;
          tax += taxable * rate;
          remaining -= taxable;
          prev = limit;
        }
        if (firstTimeBuyer) rebate = Math.min(tax, 4000);
        break;
      }
      case "BC": {
        const brackets = [
          [200000, 0.01],
          [2000000, 0.02],
          [Infinity, 0.03],
        ];
        let remaining = price;
        let prev = 0;
        for (const [limit, rate] of brackets) {
          const taxable = Math.min(remaining, limit - prev);
          if (taxable <= 0) break;
          tax += taxable * rate;
          remaining -= taxable;
          prev = limit;
        }
        if (firstTimeBuyer && price <= 835000) {
          if (price <= 500000) rebate = tax;
          else rebate = tax * ((835000 - price) / 335000);
        }
        break;
      }
      case "QC":
        // Quebec "welcome tax" (droits de mutation)
        {
          const brackets = [
            [58900, 0.005],
            [294500, 0.01],
            [500000, 0.015],
            [Infinity, 0.03],
          ];
          let remaining = price;
          let prev = 0;
          for (const [limit, rate] of brackets) {
            const taxable = Math.min(remaining, limit - prev);
            if (taxable <= 0) break;
            tax += taxable * rate;
            remaining -= taxable;
            prev = limit;
          }
        }
        break;
      case "MB":
        {
          const brackets = [
            [30000, 0],
            [90000, 0.005],
            [150000, 0.01],
            [200000, 0.015],
            [Infinity, 0.02],
          ];
          let remaining = price;
          let prev = 0;
          for (const [limit, rate] of brackets) {
            const taxable = Math.min(remaining, limit - prev);
            if (taxable <= 0) break;
            tax += taxable * rate;
            remaining -= taxable;
            prev = limit;
          }
        }
        break;
      case "NS":
        // Nova Scotia deed transfer tax ~1.5% (municipality-dependent, using Halifax rate)
        tax = price * 0.015;
        break;
      case "NB":
        tax = price * 0.01;
        break;
      case "NL":
        // Registration fee: flat amounts; simplified
        tax = 100 + Math.max(0, price - 500) * 0.004;
        break;
      case "PE":
        tax = price * 0.01;
        if (firstTimeBuyer && price <= 200000) rebate = tax;
        break;
      case "SK":
        // Saskatchewan doesn't have a land transfer tax — only title registration fee
        tax = 0;
        break;
      case "AB":
        // Alberta: no land transfer tax, only small registration fees
        tax = 50 + Math.ceil(price / 5000) * 2;
        break;
      default:
        tax = 0;
    }

    return Math.max(0, tax - rebate);
  }

  /* -------------------------------------------------- */
  /*  Mortgage Payment (monthly)                         */
  /* -------------------------------------------------- */
  function monthlyMortgagePayment(principal, annualRate, amortYears) {
    if (principal <= 0) return 0;
    const r = annualRate / 12;
    const n = amortYears * 12;
    if (r === 0) return principal / n;
    return (principal * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
  }

  /* -------------------------------------------------- */
  /*  Remaining Mortgage Balance after k months          */
  /* -------------------------------------------------- */
  function mortgageBalance(principal, annualRate, amortYears, monthsPaid) {
    if (principal <= 0) return 0;
    const r = annualRate / 12;
    const n = amortYears * 12;
    if (r === 0) return principal - (principal / n) * monthsPaid;
    const pmt = monthlyMortgagePayment(principal, annualRate, amortYears);
    return principal * Math.pow(1 + r, monthsPaid) - pmt * ((Math.pow(1 + r, monthsPaid) - 1) / r);
  }

  /* -------------------------------------------------- */
  /*  Format helpers                                     */
  /* -------------------------------------------------- */
  const fmt = (n) => {
    if (Math.abs(n) >= 1) return "$" + Math.round(n).toLocaleString("en-CA");
    return "$0";
  };

  /* -------------------------------------------------- */
  /*  Main Calculation                                   */
  /* -------------------------------------------------- */
  function calculate() {
    // Read inputs
    const price = +$("property-price").value;
    const downPayment = +$("down-payment").value;
    const mortgageRate = +$("mortgage-rate").value / 100;
    const amortYears = +$("amortization").value;
    const propTaxRate = +$("property-tax-rate").value / 100;
    const maintRate = +$("maintenance-rate").value / 100;
    const homeInsMonthly = +$("home-insurance").value;
    const appreciation = +$("home-appreciation").value / 100;
    const closingCosts = +$("closing-costs").value;
    const province = $("province").value;
    const firstTime = $("first-time-buyer").checked;

    const monthlyRent = +$("monthly-rent").value;
    const rentIncrease = +$("rent-increase").value / 100;
    const renterIns = +$("renter-insurance").value;

    const investReturn = +$("investment-return").value / 100;
    const years = +$("time-horizon").value;

    // --- Buying up-front costs ---
    const loanAmount = price - downPayment;
    const ltv = loanAmount / price;
    let cmhcPremium = 0;
    if (ltv > 0.8 && price <= 1000000) {
      cmhcPremium = loanAmount * cmhcPremiumRate(ltv);
    }
    const mortgagePrincipal = loanAmount + cmhcPremium; // CMHC added to mortgage
    const ltt = landTransferTax(price, province, firstTime);
    const upfrontBuyCost = downPayment + ltt + closingCosts;

    const monthlyMortgage = monthlyMortgagePayment(mortgagePrincipal, mortgageRate, amortYears);

    // --- Year-by-year arrays ---
    const tableRows = [];
    let buyerTotalCost = upfrontBuyCost;
    let renterTotalCost = 0;
    let renterPortfolio = downPayment + ltt + closingCosts; // renter invests the same upfront cash
    let breakEvenYear = null;
    let currentRent = monthlyRent;

    const monthlyInvRate = investReturn / 12;

    for (let y = 1; y <= years; y++) {
      // Home value at end of year y
      const homeValue = price * Math.pow(1 + appreciation, y);
      const prevHomeValue = price * Math.pow(1 + appreciation, y - 1);

      // Mortgage balance at end of year y
      const monthsEnd = Math.min(y * 12, amortYears * 12);
      const balance = Math.max(0, mortgageBalance(mortgagePrincipal, mortgageRate, amortYears, monthsEnd));
      const equity = homeValue - balance;

      // Buyer annual costs this year
      const avgHomeVal = (prevHomeValue + homeValue) / 2;
      const annualPropTax = avgHomeVal * propTaxRate;
      const annualMaint = avgHomeVal * maintRate;
      const annualHomeIns = homeInsMonthly * 12;
      const monthsThisYear = (y <= amortYears) ? 12 : 0;
      const annualMortgage = monthlyMortgage * monthsThisYear;
      const buyerAnnualCost = annualMortgage + annualPropTax + annualMaint + annualHomeIns;
      buyerTotalCost += buyerAnnualCost;

      const buyerMonthlyCost = buyerAnnualCost / 12;

      // Renter annual costs this year
      if (y > 1) currentRent *= 1 + rentIncrease;
      const annualRent = currentRent * 12;
      const annualRenterIns = renterIns * 12;
      const renterAnnualCost = annualRent + annualRenterIns;
      renterTotalCost += renterAnnualCost;

      const renterMonthlyCost = renterAnnualCost / 12;

      // Renter invests monthly difference (buyer cost − renter cost)
      // If buyer costs more, renter invests the difference; if renter costs more, renter draws from portfolio
      for (let m = 0; m < 12; m++) {
        renterPortfolio *= 1 + monthlyInvRate;
        const diff = buyerMonthlyCost - renterMonthlyCost;
        renterPortfolio += diff;
      }
      // Floor at 0 — can't go negative in this simple model
      if (renterPortfolio < 0) renterPortfolio = 0;

      // Net wealth
      const buyerNetWealth = equity - buyerTotalCost + homeValue; // owns asset
      // Simpler: buyer net wealth = home equity
      // Renter net wealth = portfolio
      const bNet = equity;
      const rNet = renterPortfolio;

      // Break-even check (buyer net wealth >= renter net wealth)
      if (breakEvenYear === null && bNet >= rNet) {
        breakEvenYear = y;
      }

      // Advantage
      const diff2 = bNet - rNet;
      const advLabel = diff2 >= 0 ? "Buy +" + fmt(diff2) : "Rent +" + fmt(-diff2);
      const advClass = diff2 >= 0 ? "advantage-buy" : "advantage-rent";

      tableRows.push({
        year: y,
        mortgagePayment: fmt(monthlyMortgage),
        buyerMonthlyCost: fmt(buyerMonthlyCost),
        homeValue: fmt(homeValue),
        equity: fmt(equity),
        buyerNet: fmt(bNet),
        rentMonthly: fmt(currentRent),
        renterMonthlyCost: fmt(renterMonthlyCost),
        renterPortfolio: fmt(renterPortfolio),
        renterNet: fmt(rNet),
        advantage: advLabel,
        advClass: advClass,
      });
    }

    // Final values
    const lastRow = tableRows[tableRows.length - 1];
    const finalEquity = price * Math.pow(1 + appreciation, years) - Math.max(0, mortgageBalance(mortgagePrincipal, mortgageRate, amortYears, Math.min(years * 12, amortYears * 12)));

    // Populate summary
    $("buy-total-cost").textContent = fmt(buyerTotalCost);
    $("buy-equity").textContent = fmt(finalEquity);
    $("buy-net-wealth").textContent = fmt(finalEquity);

    $("rent-total-cost").textContent = fmt(renterTotalCost);
    $("rent-portfolio").textContent = fmt(renterPortfolio);
    $("rent-net-wealth").textContent = fmt(renterPortfolio);

    // Verdict
    const finalDiff = finalEquity - renterPortfolio;
    if (finalDiff >= 0) {
      $("verdict-text").textContent = `Buying wins by ${fmt(finalDiff)} over ${years} years.`;
      $("verdict-text").style.color = "var(--accent-buy)";
    } else {
      $("verdict-text").textContent = `Renting wins by ${fmt(-finalDiff)} over ${years} years.`;
      $("verdict-text").style.color = "var(--accent-rent)";
    }

    if (breakEvenYear !== null) {
      $("breakeven-text").textContent = `Buying breaks even with renting at year ${breakEvenYear}.`;
    } else {
      $("breakeven-text").textContent = `Buying does not break even with renting within ${years} years.`;
    }

    // Build table
    const tbody = $("yearly-tbody");
    tbody.innerHTML = "";
    for (const r of tableRows) {
      const tr = document.createElement("tr");
      tr.innerHTML =
        `<td>${r.year}</td>` +
        `<td>${r.mortgagePayment}</td>` +
        `<td>${r.buyerMonthlyCost}</td>` +
        `<td>${r.homeValue}</td>` +
        `<td>${r.equity}</td>` +
        `<td>${r.buyerNet}</td>` +
        `<td>${r.rentMonthly}</td>` +
        `<td>${r.renterMonthlyCost}</td>` +
        `<td>${r.renterPortfolio}</td>` +
        `<td>${r.renterNet}</td>` +
        `<td class="${r.advClass}">${r.advantage}</td>`;
      tbody.appendChild(tr);
    }

    // Show results
    $("results").classList.remove("hidden");
    $("results").scrollIntoView({ behavior: "smooth" });
  }

  /* -------------------------------------------------- */
  /*  Event Listener                                     */
  /* -------------------------------------------------- */
  $("calculator-form").addEventListener("submit", function (e) {
    e.preventDefault();
    calculate();
  });
})();
