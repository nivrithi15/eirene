import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns

# Load dataset
df = pd.read_csv("PPD_dataset_v3.csv")

print("Dataset loaded:", df.shape)
print("\n========== EPDS DISTRIBUTION ==========")
print(df["EPDS Result"].value_counts())

print("\n========== PHQ9 DISTRIBUTION ==========")
print(df["PHQ9 Result"].value_counts())
print("\n========== EPDS SCORE ==========")
print(df["EPDS Score"].describe())

print("\n========== PHQ9 SCORE ==========")
print(df["PHQ9 Score"].describe())
print("\n========== AGE VS EPDS ==========")

age_groups = pd.cut(
    df["Age"],
    bins=[0, 24, 29, 34, 100],
    labels=["18-24", "25-29", "30-34", "35+"]
)

age_epds = df.groupby(
    age_groups,
    observed=True
)["EPDS Score"].mean()

print(age_epds)

sleep_column = "Relax/sleep when the newborn is asleep"

print("\n========== SLEEP VS EPDS ==========")

sleep_epds = df.groupby(
    sleep_column,
    dropna=False
)["EPDS Score"].agg(["mean", "count"])

print(sleep_epds)
rest_column = "Relax/sleep when newborn is tended "

print("\n========== REST WITH SUPPORT VS EPDS ==========")

rest_epds = df.groupby(
    rest_column,
    dropna=False
)["EPDS Score"].agg(["mean", "count"])

print(rest_epds)

support_column = "Recieved Support"

print("\n========== SUPPORT VS EPDS ==========")

support_epds = df.groupby(
    support_column,
    dropna=False
)["EPDS Score"].agg(["mean", "count"])

print(support_epds)

husband_column = "Relationship with husband"

print("\n========== HUSBAND RELATIONSHIP VS EPDS ==========")

husband_epds = df.groupby(
    husband_column,
    dropna=False
)["EPDS Score"].agg(["mean", "count"])

print(husband_epds)

inlaws_column = "Relationship with the in-laws"

print("\n========== IN-LAWS RELATIONSHIP VS EPDS ==========")

inlaws_epds = df.groupby(
    inlaws_column,
    dropna=False
)["EPDS Score"].agg(["mean", "count"])

print(inlaws_epds)

motherhood_column = "Feeling about motherhood"

print("\n========== MOTHERHOOD FEELING VS EPDS ==========")

motherhood_epds = df.groupby(
    motherhood_column,
    dropna=False
)["EPDS Score"].agg(["mean", "count"])

print(motherhood_epds)

activity_column = "Feeling for regular activities"

print("\n========== DAILY ACTIVITIES VS EPDS ==========")

activity_epds = df.groupby(
    activity_column,
    dropna=False
)["EPDS Score"].agg(["mean", "count"])

print(activity_epds)

results = {
    "Age": age_epds,
    "Sleep": sleep_epds,
    "Rest_with_support": rest_epds,
    "Support": support_epds,
    "Husband_relationship": husband_epds,
    "Inlaws_relationship": inlaws_epds,
    "Motherhood": motherhood_epds,
    "Activities": activity_epds
}

for name, result in results.items():
    result.to_csv(f"{name}_analysis.csv")

print("\nAnalysis complete!")