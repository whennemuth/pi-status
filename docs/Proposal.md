# Workflow for PI Status Request App
This is the beginning of a new cdk project for developing an app that provides an online means for both submitting for and processing requests from personnel to acquire a particular status, "PI" (Primary Investigator), with respect to the research-administration platform of our organization.
You will find 3 documents in the docs directory that provide more detail:

1. docs\BU_PI_Eligibility_Enhancement_Request_Draft_09152026.docx
This document spells out the proposal for the research-administration platform itself to be natively enhanced to accommodates these requirements. However, the app we are starting here assumes instead that that these features are developed as a separate adjunct application (this application).

2. docs\Policy on Principal Investigator (PI) Status _ Office of Research.pdf
This document covers principals, guidelines, and definitions for PI status.

3. docs\PI-Status-Request-Form.pdf
This document covers the submission form itself for PI status.

If you have any trouble reading any of these documents, perhaps you could convert copies of them into a readable format, or ask me to provide such a format.

## Related projects

The following directory comprises a workspace containing a handful of projects, of which 3 are particularly relevant to the PI Status Request App:

`C:\whennemuth\workspaces\bu_workspace\integration`

The 3 relevant projects within this workspace are:

1. integration-core
2. integration-huron-person
3. integration-huron-person-fargate

What relates these projects to the PI Status Request App are the following:

1. They deal with the integration and management of personnel data within the research-administration platform. The personnel that the PI Status Request App will be concerned with are such personnel who may request or hold PI status.
2. Many of the utilities for personnel management developed within these projects can be leveraged by the PI Status Request App to handle personnel data efficiently and consistently. This suggests potential importing and leveraging of exported modules, functions, or services from these projects within the PI Status Request App.
3. The resources created in the fargate-based project (integration-huron-person-fargate) can serve as an example for the leading choice we make among multiple choices that we decide to model our CDK stack after.
4. The dashboard subdirectory in the fargate-based project can provide insights into how to structure and implement user interfaces for managing personnel data, which may be relevant for the PI Status Request App's own dashboard or administrative interface.

## Starting point

As a starting point, I will submit for your consideration a very high level overview of the proposed approach for the PI Status Request App. This outline is tentative and meant to provide a conceptual framework for further discussion and refinement. You may find from the specification documents I have supplied, and further documentation or answers you request of me, that some of the architectural decisions or design choices may have better alternatives. I encourage you to offer such alternatives to me. The outline is sequenced as follows:

1. We focus on the user experience first. That is, we mock up navigatable screens that can be viewed in the browser that are representative of the final interface, allowing us to gather feedback and iterate on the design before delving into the underlying implementation details.
2. Once the user experience is validated, we proceed to define the underlying services and CDK resources required to support the app's functionality. My initial proposal for that is that we follow the dashboard subdirectory's structure and approach. Part of what drives that decision is the simplicity of omitting api-gateway (we use lambda directly), and use of dynamodb (versus a relational database) for the superior cost savings it offers. Again, this is open for discussion and may be adjusted based on further analysis or alternative recommendations.

## Next Steps for you

1. Review the documents I have supplied.
2. Review the related projects to understand their structure, utilities, and resources that may be leveraged for the PI Status Request App.
3. Provide feedback or suggestions on the proposed approach, including any alternative architectural decisions or design choices that may improve the app's functionality, maintainability, or cost-effectiveness. Put this feedback into the root directory of this project as a file named `TENTATIVE_PLAN.md` in the style of a plan document.

