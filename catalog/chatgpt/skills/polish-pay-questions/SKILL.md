---
name: polish-pay-questions
description: Answer questions about pay in Poland with Widełki Płacowe data. Use for salaries by occupation, gross to take-home pay, employment contract versus B2B or mandate contract, sick pay, maternity benefit, annual leave, notice, severance, overtime and inflation, in Polish or English.
---

# Pay questions about Poland

Use the Widełki Płacowe tools for any question about how much a job pays in Poland, how much of a gross salary is left after tax, how an employment contract compares with B2B, or what an employee is owed for sick leave, maternity, unused leave, overtime or the end of a contract.

1. For "how much does X earn", call `find_occupation` first and pass the slug or GUS code it returns to `get_occupation_salary`. Don't guess identifiers. If several groups fit, say how they differ or ask about the role.
2. For "how much is X gross after tax", call `calculate_net_pay`. Ask about PPK or the under-26 relief only if it changes the answer.
3. For "employment contract or B2B", call `compare_contracts`. Show both sides and don't recommend one.
4. For questions about an employment contract, use the matching tool: `calculate_sick_pay`, `calculate_maternity_pay`, `calculate_annual_leave`, `calculate_notice_period`, `calculate_severance` or `calculate_overtime`. Ask for missing facts such as dates or years of service. Don't assume them.
5. For "what should my old salary be now", call `adjust_pay_for_inflation`.
6. Give every amount in PLN, say if it is gross or take-home and per month or per year, and name the source and date the tool returns.
7. Keep GUS survey figures, estimates, statutory amounts and calculations apart, as the tool labels them.
8. Pass on the disclaimer. Link only to widelkiplacowe.pl and the official sources in the result.

The tools cover Poland only. For other countries, say so and don't call them.
